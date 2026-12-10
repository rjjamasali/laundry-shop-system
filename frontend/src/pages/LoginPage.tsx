import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { isStaffUser, useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/layout/AuthShell";
import { Button } from "../components/ui/Button";
import { Alert } from "../components/ui/Feedback";
import { Field, Input } from "../components/ui/Field";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(username, password);
      navigate(isStaffUser(user) ? "/dashboard" : "/account", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      variant="theme-blue"
      title="Welcome back"
      subtitle="Sign in to manage your laundry shop."
      footer={
        <>
          Don't have an account? <Link to="/register">Create one</Link>
          <br />
          Just checking on laundry? <Link to="/track">Track an order</Link>
        </>
      }
    >
      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}
      <form onSubmit={onSubmit}>
        <Field label="Username">
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
            required
          />
        </Field>
        <Field label="Password">
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>
        <Button type="submit" loading={submitting} className="btn-block">
          Sign in
        </Button>
      </form>
    </AuthShell>
  );
}
