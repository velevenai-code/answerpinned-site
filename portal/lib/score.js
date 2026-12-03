// Visibility score from stored audit checks only.
// Keep the portal copy and the edge-function copy identical.
// Returns null when there is nothing to score or any check is not pass/fail.
// Never invents a number. Matches public.visibility_score in the SQL migration.

export function visibilityScore(checks) {
  if (!Array.isArray(checks) || checks.length === 0) return null;
  let passWeight = 0;
  let total = 0;
  for (const check of checks) {
    const status = check && check.status;
    const weight = Number(check && check.weight);
    if (status !== "pass" && status !== "fail") return null;
    if (!Number.isFinite(weight) || weight <= 0) return null;
    total += weight;
    if (status === "pass") passWeight += weight;
  }
  if (total <= 0) return null;
  return Math.round((100 * passWeight) / total);
}
