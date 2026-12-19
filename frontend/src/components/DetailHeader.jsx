import { useLocation } from "react-router-dom";
import { Terminal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { kubectlFor } from "@/lib/kubectl";
import { cn } from "@/lib/utils";
import CopyButton from "@/components/CopyButton";
import { usePageTitle } from "@/lib/pageTitle";
import PinButton from "@/components/PinButton";

// Flat detail-page header — see .detail-head in axiom-shell.css. Bigger
// sibling of PageHeader for resource-detail pages (Pod/Node/Workload/etc):
// a small kind eyebrow, a big mono resource name, and a meta row.
export default function DetailHeader({ eyebrow, name, meta, action, className }) {
    // eyebrow is e.g. "NODE · SERVER" — use its first part ("Node") as the kind
    const { t } = useTranslation();
    const kubectl = kubectlFor(useLocation().pathname);
    const kind = typeof eyebrow === "string" ? eyebrow.split("·")[0].trim().toLowerCase() : "";
    usePageTitle(name, kind && kind[0].toUpperCase() + kind.slice(1));
    return (
        <header className={cn("detail-head", className)}>
            <div className="head-row">
                <div className="min-w-0">
                    {eyebrow && <div className="eyebrow">{eyebrow}</div>}
                    <div className="title-row">
                        <h1 className="name" title={name}>
                        {name}
                        {typeof name === "string" && <CopyButton value={name} what={name} />}
                        {kubectl && <CopyButton value={kubectl.cmd} icon={Terminal} what={t("common:ui.copy.kubectl")} />}
                    </h1>
                        <PinButton label={name} />
                    </div>
                    {meta && <div className="meta">{meta}</div>}
                </div>
                {action && <div className="r">{action}</div>}
            </div>
        </header>
    );
}
