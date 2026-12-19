// Apple-lite login — one calm viewport: brand, headline and a single
// credentials card over an animated gradient mesh and cluster constellation. Theme-aware: colours come
// from styles/tokens.css via axiom-login.css.
import { AlertCircle, Eye, EyeOff, Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import LoginBackdrop from "./LoginBackdrop";
import "../axiom-login.css";

export function PremiumLoginShell({
    logo,
    productName,
    productWordmark,
    productSubtitle,
    heroTitle,
    heroSubheadline,
    accent = "sky",
    chapterNote,
    pills,
    panelTitle,
    panelSubtitle,
    panelHint,
    footer,
    formClassName = "",
    children,
    ...rest
}) {
    const { t } = useTranslation();
    const signIn = t("auth:login.signIn");
    const tagline = heroSubheadline ?? productSubtitle ?? "";
    const formHeading = panelSubtitle ?? (panelTitle && panelTitle !== signIn ? panelTitle : signIn);
    const wordmark = (productWordmark ?? productName ?? "").trim();

    return (
        <div className="login-page" data-tone={accent} {...rest}>
            <LoginBackdrop />
            <main className="login-main" aria-label={signIn}>
                <div className="login-stack">
                    <header className="login-brand">
                        {logo ? <div className="login-logo">{logo}</div> : null}
                        <p className="login-wordmark" aria-label={productName}>
                            {wordmark}
                        </p>
                        <h1 className="login-hero-title">{heroTitle ?? `${signIn}.`}</h1>
                        {tagline ? <p className="login-tagline">{tagline}</p> : null}
                    </header>

                    {children ? (
                        <section id="login-sign-in" className="login-card-wrap" aria-label={t("auth:login.credentials")}>
                            <div className={`login-card ${formClassName}`.trim()}>
                                <p className="login-form-heading">{formHeading}</p>
                                {children}
                            </div>
                            {panelHint ? <p className="login-hint">{panelHint}</p> : null}
                        </section>
                    ) : null}

                    {pills?.length ? (
                        <div className="login-pill-row">
                            {pills.map((pill) => (
                                <span key={pill.label} data-tone={pill.tone ?? accent} className="login-pill">
                                    <span className="login-pill-dot" aria-hidden="true" />
                                    {pill.icon}
                                    {pill.label}
                                </span>
                            ))}
                        </div>
                    ) : null}
                    {chapterNote ? <p className="login-chapter-note">{chapterNote}</p> : null}
                </div>
            </main>

            {footer}
        </div>
    );
}

export function LoginError({ message, limited = false }) {
    const { t } = useTranslation();
    const Icon = limited ? Timer : AlertCircle;
    return (
        <div className={`login-alert ${limited ? "login-alert-limit" : "login-alert-error login-shake"}`} role="alert" aria-live="assertive">
            <Icon className="login-alert-icon" aria-hidden="true" />
            <div>
                <p className="login-alert-title">{limited ? t("auth:login.tooManyAttempts") : t("auth:login.unable")}</p>
                <p className="login-alert-body">{message}</p>
            </div>
        </div>
    );
}

// Floating-label field: the child <input> must have placeholder=" " so CSS
// can tell "empty" from "filled". Pass `onToggleReveal` (+ `revealed`) for a
// password show/hide button; the caller switches the input's type.
export function LoginField({ label, id, children, revealed = false, onToggleReveal }) {
    const { t } = useTranslation();
    return (
        <div className="login-field">
            {children}
            <label htmlFor={id} className="login-field-label">
                {label}
            </label>
            {onToggleReveal ? (
                <button
                    type="button"
                    className="login-reveal"
                    aria-pressed={revealed}
                    aria-label={revealed ? t("auth:login.hidePassword") : t("auth:login.showPassword")}
                    onClick={onToggleReveal}
                >
                    {revealed ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
            ) : null}
        </div>
    );
}

export function LoginSubmit({ loading, disabled, children, className = "", ...rest }) {
    return (
        <button type="submit" disabled={disabled || loading} className={`login-btn-primary ${className}`.trim()} {...rest}>
            {children}
        </button>
    );
}

export function LoginRemember({ checked, onChange, label, hint }) {
    const { t } = useTranslation();
    return (
        <div className="login-remember">
            <label>
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onChange(e.target.checked)}
                    className="login-check"
                />
                <span>{label ?? t("auth:login.rememberMe")}</span>
            </label>
            {hint ? <p className="login-remember-hint">{hint}</p> : null}
        </div>
    );
}
