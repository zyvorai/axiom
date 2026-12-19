import { useEffect, useState } from "react";
import { Rows3, Rows4 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getDensity, setDensity } from "@/lib/density";

/**
 * Comfortable / compact row density. One control for the table toolbar and Settings → Appearance:
 * both read and write the same localStorage key (lib/density.js), and either one updates the other
 * through the `axiom:density` event.
 */
export default function DensityToggle({ className = "", testIdPrefix = "density" }) {
    const { t } = useTranslation();
    const [density, setD] = useState(getDensity);
    useEffect(() => {
        const sync = () => setD(getDensity());
        window.addEventListener("axiom:density", sync);
        return () => window.removeEventListener("axiom:density", sync);
    }, []);
    return (
        <div className={`seg ${className}`.trim()} role="group" aria-label={t("common:ui.table.density")}>
            {[
                ["comfortable", Rows3],
                ["compact", Rows4],
            ].map(([id, Icon]) => (
                <button
                    key={id}
                    type="button"
                    data-testid={`${testIdPrefix}-${id}`}
                    aria-pressed={density === id}
                    title={t(`common:ui.table.${id}`)}
                    aria-label={t(`common:ui.table.${id}`)}
                    onClick={() => setDensity(id)}
                >
                    <Icon size={15} aria-hidden="true" />
                </button>
            ))}
        </div>
    );
}
