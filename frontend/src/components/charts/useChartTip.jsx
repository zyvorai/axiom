import { useCallback, useRef, useState } from "react";

/**
 * Tooltip that works for hover AND keyboard focus. Spread `bind(text)` on a mark; render
 * `<ChartTip tip={tip} />` inside the `ref` container (position: relative). Escape closes it.
 * The text is also the mark's aria-label, so nothing is only in the tooltip.
 */
export function useChartTip() {
    const ref = useRef(null);
    const [tip, setTip] = useState(null);
    const hide = useCallback(() => setTip(null), []);
    const show = useCallback((e, text) => {
        const host = ref.current?.getBoundingClientRect();
        const r = e.currentTarget.getBoundingClientRect();
        if (!host) return;
        const half = Math.min(110, host.width / 2);
        const x = Math.max(half, Math.min(host.width - half, r.left - host.left + r.width / 2));
        setTip({ text, x, y: r.top - host.top });
    }, []);
    const bind = useCallback(
        (text, onKey) => ({
            onMouseEnter: (e) => show(e, text),
            onFocus: (e) => show(e, text),
            onMouseLeave: hide,
            onBlur: hide,
            onKeyDown: (e) => {
                if (e.key === "Escape" && tip) {
                    e.stopPropagation();
                    hide();
                }
                onKey?.(e);
            },
        }),
        [show, hide, tip]
    );
    return { ref, tip, bind, hide };
}

export function ChartTip({ tip }) {
    if (!tip) return null;
    return (
        <div className="cg-tip" role="status" style={{ left: tip.x, top: tip.y }}>
            {tip.text}
        </div>
    );
}
