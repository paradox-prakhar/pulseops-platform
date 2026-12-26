// Fail closed when there are too few samples, or an unstable baseline.
export function assess({ candidate, control, restarts, ready }) {
  const rate = (list) => list.filter((r) => !r.ok).length / list.length;
  const p95 = (list) =>
    list.map((r) => r.ms).sort((a, b) => a - b)[
      Math.max(0, Math.ceil(list.length * 0.95) - 1)
    ] ?? 0;
  const samples = candidate.length,
    errors = candidate.filter((r) => !r.ok).length;
  const latency = p95(candidate);
  const enough =
    samples >= 5 &&
    control.length >= 5 &&
    !control.some((r) => !r.ok) &&
    Number.isInteger(restarts) &&
    restarts >= 0 &&
    typeof ready === "boolean" &&
    [...candidate, ...control].every(
      (r) => Number.isFinite(r.ms) && r.ms >= 0 && typeof r.ok === "boolean",
    );
  const risk = Math.min(
    100,
    (errors ? 50 : 0) +
      (latency > 500 ? 30 : 0) +
      (latency > Math.max(250, p95(control) * 3) ? 20 : 0) +
      (restarts > 0 ? 60 : 0) +
      (!ready ? 50 : 0),
  );
  const verdict = !enough
    ? "BLOCK"
    : rate(candidate) > 0.01 || risk >= 30
      ? "ABORT"
      : "PASS";
  return { samples, errors, p95: Math.round(latency * 10) / 10, risk, verdict };
}
