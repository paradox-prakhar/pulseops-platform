"use client";
import { useEffect, useRef } from "react";
import { Activity, Database, Cpu, RefreshCw } from "lucide-react";
import { useHealth, Status } from "./shared";

/** Project a dotted height field. The shape is illustration, readings come from /health/ready. */
function Mesh() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    function draw() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        d = Math.min(2, devicePixelRatio);
      canvas.width = w * d;
      canvas.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      const dark = document.documentElement.classList.contains("dark");
      const cols = Math.ceil(w / 5),
        rows = 86;
      const hill = (
        x: number,
        z: number,
        cx: number,
        cz: number,
        sx: number,
        sz: number,
      ) => Math.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2));
      for (let r = 0; r < rows; r++) {
        const z = r / (rows - 1);
        for (let c = -cols; c < cols; c++) {
          const x = (c / cols) * (0.72 + 0.87 * z) + 0.5;
          if (x < -0.01 || x > 1.01) continue;
          const height =
            0.52 * hill(x, z, 0.07, 0.49, 0.19, 0.27) +
            0.34 * hill(x, z, 0.29, 0.68, 0.18, 0.21) +
            0.63 * hill(x, z, 0.9, 0.49, 0.21, 0.25) +
            0.23 * hill(x, z, 0.63, 0.72, 0.13, 0.19) +
            0.09 * Math.sin(x * 17 - z * 9) * Math.sin(z * 3.14) +
            0.04 * Math.sin(x * 27 + z * 8);
          const y = 0.49 + z * 0.55 - height;
          const opacity = Math.min(1, (1 - y) * 5, z * 6) * (0.44 + z * 0.62);
          if (opacity <= 0) continue;
          const hot =
            height > 0.34 - 0.13 * Math.cos(12 * x + 3 * z) ||
            Math.abs(z - 0.57 - 0.1 * Math.sin(x * 12)) < 0.018;
          ctx.fillStyle = hot
            ? dark
              ? "#ff7043"
              : "#de400a"
            : dark
              ? "#d1d1cc"
              : "#393935";
          ctx.globalAlpha = opacity * (hot ? 1 : 0.72);
          ctx.beginPath();
          ctx.arc(
            x * w,
            y * h,
            (0.53 + z * 0.85) * (hot ? 1.08 : 1),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
    }
    const resize = new ResizeObserver(draw);
    resize.observe(canvas);
    const mode = new MutationObserver(draw);
    mode.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => {
      resize.disconnect();
      mode.disconnect();
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
export function Terrain() {
  const { result, refresh } = useHealth();
  return (
    <section className="terrain" aria-label="Live local diagnostics">
      <Mesh />
      <div className="pins">
        <a className="pin one" href="/status">
          <Activity /> API latency{" "}
          <b>{result ? result.roundTrip + " ms" : "—"}</b>
        </a>
        <a className="pin two" href="/status">
          <Database /> PostgreSQL{" "}
          <b>{result ? result.databaseMs.toFixed(1) + " ms" : "—"}</b>
        </a>
        <a className="pin three" href="/status">
          <Cpu /> API memory{" "}
          <b>{result ? Math.round(result.memory / 1048576) + " MB" : "—"}</b>
        </a>
      </div>
      <div className="legend wrap">
        <a href="/status">
          <Status result={result} />
        </a>
        <button onClick={refresh}>
          <span className="sr-only">Refresh diagnostics. </span>
          <span>
            {result
              ? "Updated " +
                new Date(result.checkedAt).toLocaleTimeString("en-GB")
              : "Refresh"}
          </span>
          <RefreshCw size={13} />
        </button>
      </div>
    </section>
  );
}
