export function requiredDisplaysState(count: number, configured: boolean | null) {
  if (count > 0 || configured === true) return "configured";
  return configured === false ? "unset" : "unconfirmed";
}
