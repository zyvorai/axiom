import { cn } from "@/lib/utils";

// A numbered-step header, e.g. for the Run-workload wizard's Form/Intent/
// Validate tabs or the Getting Started checklist — replaces a plain tab
// strip with an explicit sequence (01, 02, 03...) so a multi-step flow reads
// as a route with an order, not just a set of unordered options.
// steps: [{ key, label }]. `active` is the key of the current step.
export default function Stepper({ steps, active, onSelect, className }) {
    return (
        <div className={cn("flex flex-wrap items-center gap-1", className)}>
            {steps.map((s, i) => {
                const isActive = s.key === active;
                const Comp = onSelect ? "button" : "div";
                return (
                    <Comp
                        key={s.key}
                        type={onSelect ? "button" : undefined}
                        onClick={onSelect ? () => onSelect(s.key) : undefined}
                        aria-current={isActive ? "step" : undefined}
                        className={cn(
                            "flex items-center gap-2 rounded-full px-3.5 py-2 text-sm transition-[background,color,transform] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-outline)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
                            onSelect && "cursor-pointer hover:bg-muted",
                            isActive ? "bg-muted text-foreground shadow-[0_0_0_1px_var(--line)_inset]" : "text-muted-foreground"
                        )}
                    >
                        <span
                            className={cn(
                                "mono text-[12px] tabular-nums",
                                isActive ? "text-tone-link" : "text-muted-foreground"
                            )}
                        >
                            {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className={isActive ? "font-medium" : undefined}>{s.label}</span>
                    </Comp>
                );
            })}
        </div>
    );
}
