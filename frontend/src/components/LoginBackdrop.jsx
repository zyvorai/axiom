// Decorative login backdrop: a drifting gradient mesh plus an abstract
// cluster constellation (nodes + links, a few with travelling pulses).
// Purely visual: hidden from assistive tech, motion stops under
// prefers-reduced-motion (see axiom-login.css).
const NODES = [
    { id: "a", x: 120, y: 150, r: 5, tone: "sky" },
    { id: "b", x: 300, y: 70, r: 3.5, tone: "violet" },
    { id: "c", x: 430, y: 210, r: 6, tone: "sky" },
    { id: "d", x: 250, y: 300, r: 4, tone: "emerald" },
    { id: "e", x: 80, y: 380, r: 3.5, tone: "amber" },
    { id: "f", x: 520, y: 380, r: 4.5, tone: "violet" },
    { id: "g", x: 350, y: 470, r: 5, tone: "emerald" },
    { id: "h", x: 170, y: 520, r: 3.5, tone: "sky" },
];
const LINKS = [
    ["a", "b"], ["b", "c"], ["a", "d"], ["c", "d"], ["d", "e"],
    ["c", "f"], ["d", "g"], ["f", "g"], ["e", "h"], ["g", "h"], ["a", "c"],
];
const PULSES = [0, 3, 6, 9];

const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));

function Constellation({ className }) {
    return (
        <svg className={className} viewBox="0 0 600 600" fill="none" aria-hidden="true" focusable="false">
            {LINKS.map(([from, to], i) => (
                <line key={i} className="login-link" x1={byId[from].x} y1={byId[from].y} x2={byId[to].x} y2={byId[to].y} />
            ))}
            {PULSES.map((i, k) => {
                const [from, to] = LINKS[i];
                return (
                    <line
                        key={`p${i}`}
                        className="login-pulse"
                        style={{ animationDelay: `${k * 1.7}s` }}
                        x1={byId[from].x}
                        y1={byId[from].y}
                        x2={byId[to].x}
                        y2={byId[to].y}
                        pathLength="100"
                    />
                );
            })}
            {NODES.map((n, i) => (
                <g key={n.id} data-tone={n.tone} className="login-node" style={{ animationDelay: `${i * 0.6}s` }}>
                    <circle className="login-node-halo" cx={n.x} cy={n.y} r={n.r * 3} />
                    <circle className="login-node-core" cx={n.x} cy={n.y} r={n.r} />
                </g>
            ))}
        </svg>
    );
}

export default function LoginBackdrop() {
    return (
        <div className="login-backdrop" aria-hidden="true">
            <span className="login-blob login-blob-a" />
            <span className="login-blob login-blob-b" />
            <span className="login-blob login-blob-c" />
            <span className="login-blob login-blob-d" />
            <Constellation className="login-constellation login-constellation-left" />
            <Constellation className="login-constellation login-constellation-right" />
            <span className="login-grain" />
        </div>
    );
}
