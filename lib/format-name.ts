/**
 * Format a name as "First L." for display throughout the app.
 * If lastName is empty/missing, returns just the first name.
 */
export function formatDisplayName(firstName: string, lastName?: string | null): string {
  const first = firstName.trim();
  const last = lastName?.trim();
  if (!last) return first;
  return `${first} ${last[0].toUpperCase()}.`;
}
