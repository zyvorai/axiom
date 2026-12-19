import { useRef } from "react";
import { ChartTip, useChartTip } from "./useChartTip";
import { cellLevel } from "@/lib/chartData.mjs";
import "@/styles/charts.css";

/**
 * Row x column count grid. It is a real <table> (the numbers are the data), shaded in one hue by
 * level 0-4; every cell prints its count so shade is never the only cue. One tab stop; arrow keys
 * move between cells and each cell shows a tooltip on hover or focus.
 * rows: [{ key, label, cells: number[] }], cols: [{ key, label }], cellTip(row, col, value) -> string.
 */
export default function Heatmap({ rows, cols, cellTip, caption, rowHeader, linkRow }) {
    const { ref, tip, bind, hide } = useChartTip();
    const grid = useRef(null);
    const max = Math.max(1, ...rows.flatMap((r) => r.cells));
    const move = (e, ri, ci) => {
        const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0], Home: [0, -ci], End: [0, cols.length - 1 - ci] }[e.key];
        if (!d) return;
        const nr = Math.max(0, Math.min(rows.length - 1, ri + d[0]));
        const nc = Math.max(0, Math.min(cols.length - 1, ci + d[1]));
        e.preventDefault();
        grid.current?.querySelector(`[data-cell="${nr}-${nc}"]`)?.focus();
    };
    return (
        <div className="cg-wrap" ref={ref}>
            <div className="cg-scroll" tabIndex={-1}>
                <table className="cg-heat" ref={grid} onMouseLeave={hide}>
                    <caption className="sr-only">{caption}</caption>
                    <thead>
                        <tr>
                            <th scope="col">
                                <span className="sr-only">{rowHeader}</span>
                            </th>
                            {cols.map((c) => (
                                <th key={c.key} scope="col">
                                    {c.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r, ri) => (
                            <tr key={r.key}>
                                <th scope="row" title={r.label}>
                                    {linkRow ? linkRow(r) : r.label}
                                </th>
                                {r.cells.map((v, ci) => {
                                    const text = cellTip(r, cols[ci], v);
                                    return (
                                        <td
                                            key={cols[ci].key}
                                            data-cell={`${ri}-${ci}`}
                                            data-level={cellLevel(v, max)}
                                            tabIndex={ri === 0 && ci === 0 ? 0 : -1}
                                            aria-label={text}
                                            {...bind(text, (e) => move(e, ri, ci))}
                                        >
                                            {v}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <ChartTip tip={tip} />
        </div>
    );
}
