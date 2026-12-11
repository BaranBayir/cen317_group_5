import { useEffect, useState, type FormEvent } from "react";

export type AuthUser = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  roles: string[];
};

type AuthMode = "login" | "register";

async function readApiError(response: Response): Promise<string> {
  const data = await response.json().catch(() => ({})) as {
    detail?: string;
    title?: string;
    message?: string;
    errors?: Record<string, string[]>;
  };

  const validationMessage = data.errors
    ? Object.values(data.errors).flat().find(Boolean)
    : undefined;

  return data.detail || validationMessage || data.message || data.title ||
    `İşlem başarısız oldu (HTTP ${response.status}).`;
}

async function getCsrfToken(): Promise<string> {
  const response = await fetch("/api/auth/csrf", {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  const data = await response.json() as { requestToken?: string };

  if (!data.requestToken) {
    throw new Error("Güvenlik doğrulama anahtarı alınamadı.");
  }

  return data.requestToken;
}

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const token = await getCsrfToken();

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      "X-CSRF-TOKEN": token,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return await response.json() as T;
}

type AuthControlsProps = {
  onUserChange?: (user: AuthUser | null) => void;
};

function AuthControls({ onUserChange }: AuthControlsProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<AuthMode>("login");
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadCurrentUser() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "include",
        });

        if (response.ok) {
          const currentUser = await response.json() as AuthUser;

          if (!cancelled) {
            setUser(currentUser);
            onUserChange?.(currentUser);
          }
        }
      } catch {
        // API bağlantısı yoksa kullanıcı giriş yapmamış kabul edilir.
      }
    }

    void loadCurrentUser();

    return () => {
      cancelled = true;
    };
  }, [onUserChange]);

  function openAuthModal(selectedMode: AuthMode) {
    setMode(selectedMode);
    setError("");
    setInfo("");
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);

    try {
      if (mode === "register") {
        await postJson<unknown>("/api/auth/register", {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        });

        setMode("login");
        setPassword("");
        setConfirmPassword("");
        setInfo("Hesabınız oluşturuldu. Şimdi giriş yapabilirsiniz.");
      } else {
        const signedInUser = await postJson<AuthUser>("/api/auth/login", {
          email: email.trim(),
          password,
          rememberMe,
        });

        setUser(signedInUser);
        onUserChange?.(signedInUser);
        setModalOpen(false);
        setPassword("");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Bir hata oluştu."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    setLogoutError("");

    try {
      await postJson<void>("/api/auth/logout");
      setUser(null);
      onUserChange?.(null);
    } catch (err) {
      setLogoutError(
        err instanceof Error ? err.message : "Çıkış yapılamadı."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="auth-actions">
        {user ? (
          <>
            <span className="auth-welcome">
              Merhaba, {user.firstName}
            </span>
            <button
              type="button"
              className="auth-button auth-logout"
              onClick={handleLogout}
              disabled={busy}
            >
              {busy ? "Bekleyin..." : "Çıkış Yap"}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="auth-button auth-login"
              onClick={() => openAuthModal("login")}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              className="auth-button auth-register"
              onClick={() => openAuthModal("register")}
            >
              Kayıt Ol
            </button>
          </>
        )}
      </div>

      {logoutError && (
        <span className="auth-logout-error" role="alert">
          {logoutError}
        </span>
      )}

      {modalOpen && (
        <div className="auth-backdrop">
          <section
            className="auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-title"
          >
            <button
              type="button"
              className="auth-close"
              onClick={() => setModalOpen(false)}
              aria-label="Pencereyi kapat"
            >
              ×
            </button>

            <h2 id="auth-title">
              {mode === "login" ? "Hoş Geldiniz" : "Hesap Oluştur"}
            </h2>
            <p className="auth-subtitle">
              {mode === "login"
                ? "Devam etmek için hesabınıza giriş yapın."
                : "Lezzet Kapında ailesine katılın."}
            </p>

            <div className="auth-tabs">
              <button
                type="button"
                className={mode === "login" ? "active" : ""}
                onClick={() => {
                  setMode("login");
                  setError("");
                  setInfo("");
                }}
              >
                Giriş Yap
              </button>
              <button
                type="button"
                className={mode === "register" ? "active" : ""}
                onClick={() => {
                  setMode("register");
                  setError("");
                  setInfo("");
                }}
              >
                Kayıt Ol
              </button>
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              {mode === "register" && (
                <>
                  <label className="auth-label" htmlFor="auth-first-name">
                    Ad
                  </label>
                  <input
                    id="auth-first-name"
                    className="auth-input"
                    type="text"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    maxLength={100}
                    required
                  />

                  <label className="auth-label" htmlFor="auth-last-name">
                    Soyad
                  </label>
                  <input
                    id="auth-last-name"
                    className="auth-input"
                    type="text"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    maxLength={100}
                    required
                  />
                </>
              )}

              <label className="auth-label" htmlFor="auth-email">
                E-posta
              </label>
              <input
                id="auth-email"
                className="auth-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={255}
                required
              />

              <label className="auth-label" htmlFor="auth-password">
                Şifre
              </label>
              <input
                id="auth-password"
                className="auth-input"
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={mode === "register" ? 8 : undefined}
                maxLength={128}
                required
              />

              {mode === "register" && (
                <>
                  <label className="auth-label" htmlFor="auth-confirm-password">
                    Şifre Tekrar
                  </label>
                  <input
                    id="auth-confirm-password"
                    className="auth-input"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    maxLength={128}
                    required
                  />
                </>
              )}

              {mode === "login" && (
                <label className="auth-remember">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  Beni hatırla
                </label>
              )}

              {error && (
                <p className="auth-message auth-error" role="alert">
                  {error}
                </p>
              )}

              {info && (
                <p className="auth-message auth-info" role="status">
                  {info}
                </p>
              )}

              <button
                type="submit"
                className="auth-submit"
                disabled={busy}
              >
                {busy
                  ? "Lütfen bekleyin..."
                  : mode === "login"
                    ? "Giriş Yap"
                    : "Hesap Oluştur"}
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export default AuthControls;
