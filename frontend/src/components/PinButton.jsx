import { Star } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { togglePin, usePins } from "@/lib/pins";
import { cn } from "@/lib/utils";

/** The star in a page header: pins this page to the top of the navigation panels. */
export default function PinButton({ label, className }) {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const pins = usePins();
    if (!label || typeof label !== "string") return null;
    const pinned = pins.some((p) => p.to === pathname);
    const text = t(pinned ? "nav:pins.unpin" : "nav:pins.pin", { name: label });
    return (
        <button
            type="button"
            className={cn("pin-btn", pinned && "is-pinned", className)}
            aria-pressed={pinned}
            aria-label={text}
            title={text}
            data-testid="pin-button"
            onClick={() => togglePin(pathname, label)}
        >
            <Star size={15} aria-hidden="true" fill={pinned ? "currentColor" : "none"} />
        </button>
    );
}
