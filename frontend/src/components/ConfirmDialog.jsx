import { createContext, useCallback, useContext, useRef, useState } from "react";
import i18n from "@/lib/i18n";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const ConfirmContext = createContext(null);

// A single shared confirmation dialog for every destructive action in the
// app, so a misclick on a trash icon can't silently delete a production
// Secret/Namespace/Workload. Always names the specific consequence in
// `description` — never a bare "Are you sure?" — matching how a careful
// product should talk about something that can't be undone.
export function ConfirmProvider({ children }) {
    const [state, setState] = useState(null);
    const resolveRef = useRef(null);

    const confirm = useCallback((opts) => {
        return new Promise((resolve) => {
            resolveRef.current = resolve;
            setState({
                title: opts.title || i18n.t("dialogs:confirm.title"),
                description: opts.description || i18n.t("dialogs:confirm.description"),
                confirmLabel: opts.confirmLabel || i18n.t("common:actions.delete"),
                cancelLabel: opts.cancelLabel || i18n.t("common:actions.cancel"),
                danger: opts.danger !== false,
                items: Array.isArray(opts.items) ? opts.items : null,
            });
        });
    }, []);

    const settle = (value) => {
        resolveRef.current?.(value);
        resolveRef.current = null;
        setState(null);
    };

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <AlertDialog open={!!state} onOpenChange={(open) => !open && settle(false)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{state?.title}</AlertDialogTitle>
                        <AlertDialogDescription>{state?.description}</AlertDialogDescription>
                        {state?.items && state.items.length > 0 && (
                            <ul className="confirm-items scrollbar-thin" data-testid="confirm-items" aria-label={i18n.t("dialogs:confirm.objects")}>
                                {state.items.slice(0, 8).map((x) => (
                                    <li key={x} className="mono">
                                        {x}
                                    </li>
                                ))}
                                {state.items.length > 8 && <li data-testid="confirm-more">{i18n.t("dialogs:confirm.more", { count: state.items.length - 8 })}</li>}
                            </ul>
                        )}
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => settle(false)}>
                            {state?.cancelLabel}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => settle(true)}
                            className={state?.danger ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
                        >
                            {state?.confirmLabel}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </ConfirmContext.Provider>
    );
}

// Returns confirm(opts) => Promise<boolean>. opts: { title, description,
// confirmLabel, cancelLabel, danger }. Resolves true only if the user
// clicked the (by default destructive-styled) confirm action. `items` (names)
// are listed in the dialog, the first 8 and a count of the rest.
export function useConfirm() {
    const ctx = useContext(ConfirmContext);
    if (!ctx) {
        throw new Error("useConfirm must be used within a ConfirmProvider");
    }
    return ctx;
}
