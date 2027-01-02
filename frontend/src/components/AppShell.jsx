import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "@/axiom-shell.css";
import "@/styles/type-scale.css";
import "@/styles/tables.css";
import TopBar from "@/components/TopBar";
import CommandPalette from "@/components/CommandPalette";
import TableTools from "@/components/TableTools";
import ShortcutsDialog from "@/components/ShortcutsDialog";
import { NamespaceProvider, useNamespace } from "@/lib/namespace";
import { useShortcuts } from "@/lib/shortcuts";
import Breadcrumbs from "@/components/Breadcrumbs";
import ViewerBanner from "@/components/ViewerBanner";
import { ConfirmProvider } from "@/components/ConfirmDialog";
import { AiAssistantProvider } from "@/components/AiAssistantDrawer";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorBoundary from "@/components/ErrorBoundary";
import MfaEnrollmentGate from "@/components/MfaEnrollmentGate";
import { useAuth } from "@/lib/auth";
import LoadErrorBanner from "@/components/LoadErrorBanner";
import { clearApiFailures } from "@/lib/apiHealth";
import { defaultTitle } from "@/lib/pageTitle";
import { recordPage } from "@/lib/recent";
import { NAV_ITEMS, navLabel } from "@/constants/navItems";

export default function AppShell() {
    return (
        <NamespaceProvider>
            <Shell />
        </NamespaceProvider>
    );
}

function Shell() {
    const { namespace, restricted } = useNamespace();
    const { user } = useAuth();
    const { t, i18n } = useTranslation();
    // AXIOM_REQUIRE_MFA covers this account but it has not enrolled: the API
    // refuses everything except enrolment, so show only the enrolment screen.
    const mfaGated = !!(user?.mfa?.required && !user.mfa.enrolled);
    useShortcuts();
    const mainRef = useRef(null);
    const { pathname } = useLocation();
    const firstRender = useRef(true);
    const [retryKey, setRetryKey] = useState(0);
    const retry = () => {
        clearApiFailures();
        setRetryKey((k) => k + 1); // remounts the page, so it refetches
    };
    // Reset to a route-based title on navigation. A layout effect runs before every passive effect,
    // so a page's own usePageTitle still wins; this only covers states with no header
    // (loading, "not found", a deleted job) that would otherwise keep a stale/generic title.
    useLayoutEffect(() => {
        document.title = defaultTitle(pathname, NAV_ITEMS.map((n) => ({ ...n, label: navLabel(t, n) })));
    }, [pathname, t, i18n.language]);
    // remember the page for the command palette's Recent group, once its own title has been set
    useEffect(() => {
        const id = setTimeout(() => recordPage(pathname, document.title.replace(/ · Axiom$/, "")), 700);
        return () => clearTimeout(id);
    }, [pathname]);
    // failures belong to the page that caused them
    useEffect(() => clearApiFailures(), [pathname]);

    // SPA navigation doesn't move focus, so keyboard/screen-reader users are left on the
    // navigation link they activated. After a route change, move focus to <main> (not on the
    // initial load, and only when nothing inside the page already took it).
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        const main = mainRef.current;
        if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
    }, [pathname]);

    return (
        <ConfirmProvider>
            <AiAssistantProvider>
            <div className="ax">
                <a
                    href="#main-content"
                    className="skip-link"
                    onClick={(e) => {
                        e.preventDefault();
                        mainRef.current?.focus();
                    }}
                >
                    {t("nav:shell.skipToContent")}
                </a>
                <CommandPalette />
                <TableTools />
                <ShortcutsDialog />
                <TopBar />
                    <main className="main" id="main-content" tabIndex={-1} ref={mainRef}>
                        <Breadcrumbs />
                        <ViewerBanner />
                        <LoadErrorBanner onRetry={retry} />
                        <ErrorBoundary resetKey={`${pathname}:${retryKey}`} onRetry={retry}>
                        <Suspense
                            key={retryKey}
                            fallback={
                                <div className="page" aria-busy="true">
                                    <Skeleton className="h-16 w-1/3" />
                                    <Skeleton className="mt-6 h-64 w-full rounded-3xl" />
                                </div>
                            }
                        >
                            {mfaGated ? <MfaEnrollmentGate /> : <Outlet key={restricted ? namespace : ""} />}
                        </Suspense>
                        </ErrorBoundary>
                    </main>
            </div>
            </AiAssistantProvider>
        </ConfirmProvider>
    );
}
