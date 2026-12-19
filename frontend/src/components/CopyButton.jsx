import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { copyText } from "@/lib/troubleshoot";
import { cn } from "@/lib/utils";

/**
 * A small icon button that copies `value` (an id, IP, host, URL or command). `what` names the thing
 * for assistive technology ("Copy {{what}}"); the icon turns into a check for a moment.
 * Always visible on touch screens, revealed on hover/focus of its row on a pointer device (see
 * `.copy-btn` in styles/tables.css).
 */
export default function CopyButton({ value, what, className, icon: Icon = Copy }) {
    const { t } = useTranslation();
    const [done, setDone] = useState(false);
    const timer = useRef(0);
    useEffect(() => () => clearTimeout(timer.current), []);
    if (value === undefined || value === null || value === "" || value === "—") return null;
    const label = t("common:ui.copy.label", { what: what || String(value) });
    const copy = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!(await copyText(String(value)))) return;
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1500);
    };
    return (
        <button type="button" className={cn("copy-btn", done && "is-done")} aria-label={done ? t("common:ui.copy.done", { what: what || String(value) }) : label} title={label} data-testid="copy-button" onClick={copy}>
            {done ? <Check size={13} aria-hidden="true" /> : <Icon size={13} aria-hidden="true" />}
        </button>
    );
}
