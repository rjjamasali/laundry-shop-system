import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/layout/AuthShell";
import { Button } from "../components/ui/Button";
import { Alert } from "../components/ui/Feedback";
import { Field, Input } from "../components/ui/Field";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    phone: "",
    password: "",
    password_confirm: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await register(form);
      navigate("/account", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Register to track your orders and stay updated."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
      <form onSubmit={onSubmit}>
        <div className="form-grid">
          <Field label="Username" error={fieldErrors.username}>
            <Input
              value={form.username}
              onChange={(e) => update("username", e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </Field>
          <Field label="Phone number" error={fieldErrors.phone}>
            <Input
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
              placeholder="09XXXXXXXXX"
              autoComplete="tel"
              required
            />
          </Field>
          <Field label="First name" error={fieldErrors.first_name}>
            <Input
              value={form.first_name}
              onChange={(e) => update("first_name", e.target.value)}
              autoComplete="given-name"
            />
          </Field>
          <Field label="Last name" error={fieldErrors.last_name}>
            <Input
              value={form.last_name}
              onChange={(e) => update("last_name", e.target.value)}
              autoComplete="family-name"
            />
          </Field>
          <div className="span-2">
            <Field label="Email" error={fieldErrors.email}>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                autoComplete="email"
                required
              />
            </Field>
          </div>
          <Field label="Password" error={fieldErrors.password}>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              autoComplete="new-password"
              required
            />
          </Field>
          <Field label="Confirm password" error={fieldErrors.password_confirm}>
            <Input
              type="password"
              value={form.password_confirm}
              onChange={(e) => update("password_confirm", e.target.value)}
              autoComplete="new-password"
              required
            />
          </Field>
        </div>
        <Button type="submit" loading={submitting} className="btn-block">
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
