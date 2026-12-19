import { toast } from "sonner";
import i18n from "@/lib/i18n";

/**
 * A success toast with an Undo button, for cheap reversible actions (cordon, suspend, stop):
 * no confirm dialog first, a few seconds to take it back after. `undo` performs the inverse call and
 * may throw; its failure is reported. Destructive actions keep the confirm dialog instead.
 */
export function toastUndo(message, undo, { description } = {}) {
    toast.success(message, {
        description,
        duration: 9000,
        action: {
            label: i18n.t("common:ui.undo.label"),
            onClick: async () => {
                try {
                    await undo();
                    toast.success(i18n.t("common:ui.undo.done"));
                } catch (e) {
                    toast.error(i18n.t("common:ui.undo.failed"), { description: e?.response?.data?.error || e.message });
                }
            },
        },
    });
}
