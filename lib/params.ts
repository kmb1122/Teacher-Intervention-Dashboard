/** Reads a database id from a URL or form. Null if it cannot be one. */
export function parseId(value: unknown): number | null {
  const text = String(value ?? "");
  if (!/^\d{1,10}$/.test(text)) return null;
  const id = Number(text);
  return id > 0 && id <= 2147483647 ? id : null;
}
