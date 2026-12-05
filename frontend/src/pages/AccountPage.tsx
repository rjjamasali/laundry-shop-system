import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, tokenStore } from "../api/client";
import type { Paginated, Service, User } from "../api/types";
import { useApiQuery, useDebounced, toErrorMessage } from "../hooks/useApiQuery";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { StatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Alert, EmptyState, Loading } from "../components/ui/Feedback";
import { Field, Input } from "../components/ui/Field";
import { Pagination } from "../components/ui/Pagination";
import { fmtDate, initials, money } from "../utils/format";

const PAGE_SIZE = 20;

export default function AccountPage() {
  const { user, setUser } = useAuth();

  const [email, setEmail] = useState(user?.email ?? "");
  const [firstName, setFirstName] = useState(user?.first_name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [serviceSearchInput, setServiceSearchInput] = useState("");
  const serviceSearch = useDebounced(serviceSearchInput);
  const [servicePage, setServicePage] = useState(1);
  const { data: services, loading: servicesLoading } = useApiQuery(
    () =>
      api<Paginated<Service>>("/services/", {
        query: { search: serviceSearch, page: servicePage },
      }),
    [serviceSearch, servicePage]
  );

  if (!user) return null;

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileErrors({});
    setProfileError(null);
    setProfileMessage(null);
    try {
      const updated = await api<User>("/auth/me/", {
        method: "PATCH",
        body: {
          email,
          first_name: firstName,
          last_name: lastName,
          phone,
        },
      });
      setUser(updated);
      setProfileMessage("Profile updated successfully.");
    } catch (err) {
      if (err instanceof ApiError) setProfileErrors(err.fieldErrors);
      setProfileError(toErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordErrors({});
    setPasswordError(null);
    setPasswordMessage(null);
    try {
      const response = await api<{ token: string }>("/auth/change-password/", {
        method: "POST",
        body: {
          old_password: oldPassword,
          new_password: newPassword,
          new_password_confirm: confirmPassword,
        },
      });
      tokenStore.set(response.token);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Password changed successfully.");
    } catch (err) {
      if (err instanceof ApiError) setPasswordErrors(err.fieldErrors);
      setPasswordError(toErrorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="public-page">
      <header className="public-header">
        <span className="public-header-brand">
          <span className="brand-mark">
            <Icon name="wash" size={19} />
          </span>
          Laundry Shop
        </span>
        <Link className="btn btn-outline btn-sm" to="/track">
          Track an order
        </Link>
      </header>
      <div className="public-body">
        <div className="public-panel">
          <div className="stack">
            <div className="card">
              <div className="card-body">
                <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                  <span className="avatar avatar-lg">
                    {initials(user.full_name || user.username)}
                  </span>
                  <div>
                    <div className="page-title" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                      {user.full_name || user.username}
                      <StatusBadge value={user.role} />
                    </div>
                    <div className="page-sub">
                      @{user.username} · Member since {fmtDate(user.date_joined)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div className="card-title">Profile</div>
              </div>
              <div className="card-body">
                {profileError ? (
                  <div style={{ marginBottom: 14 }}>
                    <Alert variant="error">{profileError}</Alert>
                  </div>
                ) : null}
                {profileMessage ? (
                  <div style={{ marginBottom: 14 }}>
                    <Alert variant="success">{profileMessage}</Alert>
                  </div>
                ) : null}
                <form onSubmit={saveProfile}>
                  <div className="form-grid">
                    <Field label="First name" error={profileErrors.first_name}>
                      <Input
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </Field>
                    <Field label="Last name" error={profileErrors.last_name}>
                      <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                    </Field>
                    <Field label="Email" error={profileErrors.email}>
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </Field>
                    <Field label="Phone" error={profileErrors.phone}>
                      <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </Field>
                  </div>
                  <Button type="submit" loading={savingProfile}>
                    Save profile
                  </Button>
                </form>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div className="card-title">Change password</div>
              </div>
              <div className="card-body">
                {passwordError ? (
                  <div style={{ marginBottom: 14 }}>
                    <Alert variant="error">{passwordError}</Alert>
                  </div>
                ) : null}
                {passwordMessage ? (
                  <div style={{ marginBottom: 14 }}>
                    <Alert variant="success">{passwordMessage}</Alert>
                  </div>
                ) : null}
                <form onSubmit={changePassword}>
                  <div className="form-grid">
                    <div className="span-2">
                      <Field label="Current password" error={passwordErrors.old_password}>
                        <Input
                          type="password"
                          value={oldPassword}
                          onChange={(e) => setOldPassword(e.target.value)}
                          autoComplete="current-password"
                          required
                        />
                      </Field>
                    </div>
                    <Field label="New password" error={passwordErrors.new_password}>
                      <Input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                    </Field>
                    <Field
                      label="Confirm new password"
                      error={passwordErrors.new_password_confirm}
                    >
                      <Input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                    </Field>
                  </div>
                  <Button type="submit" loading={savingPassword}>
                    Change password
                  </Button>
                </form>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div className="card-title">Our services</div>
                <div style={{ maxWidth: 240 }}>
                  <Input
                    value={serviceSearchInput}
                    onChange={(e) => {
                      setServiceSearchInput(e.target.value);
                      setServicePage(1);
                    }}
                    placeholder="Search services…"
                  />
                </div>
              </div>
              {servicesLoading ? (
                <Loading />
              ) : !services || services.results.length === 0 ? (
                <EmptyState icon="services" title="No services found" />
              ) : (
                <>
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Service</th>
                          <th className="cell-num">Price / kg</th>
                          <th>Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        {services.results.map((service) => (
                          <tr key={service.id}>
                            <td className="cell-strong">{service.name}</td>
                            <td className="cell-num">{money(service.price)}</td>
                            <td style={{ color: "var(--text-2)" }}>
                              {service.description || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ padding: "0 14px" }}>
                    <Pagination
                      page={servicePage}
                      pageSize={PAGE_SIZE}
                      count={services.count}
                      onPage={setServicePage}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
