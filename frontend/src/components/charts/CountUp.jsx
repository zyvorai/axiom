import { useEffect, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** Number that eases to its value when it first appears or changes. */
export default function CountUp({ value }) {
    const reduced = useReducedMotion();
    const [shown, setShown] = useState(reduced ? value : 0);
    useEffect(() => {
        if (reduced) {
            setShown(value);
            return undefined;
        }
        const controls = animate(shown, value, {
            duration: 0.9,
            ease: [0.28, 0.11, 0.32, 1],
            onUpdate: (v) => setShown(v),
        });
        return () => controls.stop();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from the last shown value
    }, [value, reduced]);
    return <>{Math.round(shown)}</>;
}
