import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";

/** Number that eases to its value once it scrolls into view, and again when it changes. */
export default function CountUp({ value }) {
    const reduced = useReducedMotion();
    const ref = useRef(null);
    const seen = useInView(ref, { once: true, margin: "0px 0px -8% 0px" });
    const [shown, setShown] = useState(reduced ? value : 0);
    useEffect(() => {
        if (reduced) {
            setShown(value);
            return undefined;
        }
        if (!seen) return undefined;
        const controls = animate(shown, value, {
            duration: 0.9,
            ease: [0.28, 0.11, 0.32, 1],
            onUpdate: (v) => setShown(v),
        });
        return () => controls.stop();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from the last shown value
    }, [value, reduced, seen]);
    return <span ref={ref}>{Math.round(shown)}</span>;
}
