import { formatDate, formatRelative } from "../format";

/**
 * "3 minutes ago". The text depends on the current time, so it can differ by a
 * second between the server render and hydration; that difference is expected.
 */
export function RelativeTime({ value }: { value: string }) {
  return (
    <time dateTime={value} title={formatDate(value, "PPpp")} suppressHydrationWarning>
      {formatRelative(value)}
    </time>
  );
}
