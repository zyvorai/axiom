// Apple-lite login — one calm viewport: brand, headline and a single
// credentials card over an animated gradient mesh and cluster constellation. Theme-aware: colours come
// from styles/tokens.css via axiom-login.css.
import { AlertCircle, Eye, EyeOff, Timer } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import LoginBackdrop from "./LoginBackdrop";
import LoginPreview from "./LoginPreview";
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
    const reduce = useReducedMotion();
    // Spring entrance; under prefers-reduced-motion the content simply appears.
    const enter = (delay) =>
        reduce
            ? {}
            : {
                  initial: { opacity: 0, y: 24, scale: 0.985 },
                  animate: { opacity: 1, y: 0, scale: 1 },
                  transition: { type: "spring", stiffness: 120, damping: 20, mass: 0.9, delay },
              };

    return (
        <div className="login-page" data-tone={accent} {...rest}>
            <LoginBackdrop />
            <main className="login-main" aria-label={signIn}>
                <div className="login-stack">
                    <motion.header className="login-brand" {...enter(0)}>
                        {logo ? <div className="login-logo">{logo}</div> : null}
                        <p className="login-wordmark" aria-label={productName}>
                            {wordmark}
                        </p>
                        <h1 className="login-hero-title">{heroTitle ?? `${signIn}.`}</h1>
                        {tagline ? <p className="login-tagline">{tagline}</p> : null}
                    </motion.header>

                    {children ? (
                        <motion.section id="login-sign-in" className="login-card-wrap" aria-label={t("auth:login.credentials")} {...enter(0.12)}>
                            <div className={`login-card ${formClassName}`.trim()}>
                                <p className="login-form-heading">{formHeading}</p>
                                {children}
                            </div>
                            {panelHint ? <p className="login-hint">{panelHint}</p> : null}
                        </motion.section>
                    ) : null}

                    <motion.div className="login-preview-wrap" {...enter(0.24)}>
                        <LoginPreview />
                    </motion.div>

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
