import { useTranslation } from "react-i18next";
import { INTEGRATIONS } from "@/lib/integrations";
import { BRAND_PATHS } from "@/lib/brandIcons";
import "@/styles/charts.css";

/**
 * "Works with" strip: the technologies Axiom reads or integrates with (see lib/integrations.js
 * for the evidence behind each). Glyphs are monochrome simple-icons paths (CC0) in currentColor;
 * the name is always text. Compatibility only: no partnership or endorsement is implied.
 */
export default function Integrations({ headingId = "works-with-h", compact = false }) {
    const { t } = useTranslation();
    return (
        <section aria-labelledby={headingId} data-testid="works-with">
            <div className="section-h">
                <h2 id={headingId}>{t("pages:charts.worksWith.title")}</h2>
                {!compact && <p>{t("pages:charts.worksWith.description")}</p>}
            </div>
            <div className="card">
                <ul className="cg-brands">
                    {INTEGRATIONS.map((i) => (
                        <li key={i.id}>
                            <a className="cg-brand" href={i.href} target="_blank" rel="noopener noreferrer" data-testid={`brand-${i.id}`}>
                                {i.icon && BRAND_PATHS[i.icon] ? (
                                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                        <path d={BRAND_PATHS[i.icon]} />
                                    </svg>
                                ) : null}
                                <span>{i.name}</span>
                                {i.note ? <small>{t(`pages:charts.worksWith.note.${i.note}`)}</small> : null}
                                <span className="sr-only">{t("pages:charts.worksWith.opensDocs")}</span>
                            </a>
                        </li>
                    ))}
                </ul>
                <p className="cg-brands-note">{t("pages:charts.worksWith.disclaimer")}</p>
            </div>
        </section>
    );
}
