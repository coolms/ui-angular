/**
 * Range-picker profile-format helpers: date and time format and parse in the person's profile formats, never the
 * device's. The pickers keep canonical values (`YYYY-MM-DD` and `HH:mm`); only what is shown follows the profile.
 *
 * The rules live in `@coolms/ui-client` (the period), shared with every drawing; these names stay for the pickers
 * that call them.
 *
 * Supported date formats (the profile's calendar options): yyyy-MM-dd, dd/MM/yyyy, MM/dd/yyyy, dd MMM yyyy,
 * MMM d, yyyy. Times: 24h (HH:mm) and 12h (h:mm AM/PM). Parsers accept either time form, with or without leading
 * zeros; anything that is not a date or a time gives null, so the caller keeps its previous value.
 */
import { formatDate, formatTime, parseDate, parseTime } from '@coolms/ui-client';

/** A canonical `YYYY-MM-DD` in the person's date format. */
export function formatLocalDate(canonical: string, format: string | null | undefined): string {
    return formatDate(canonical, format);
}

/** A date typed in the person's date format, as `YYYY-MM-DD`; '' when empty; null when it is not a date. */
export function parseLocalDate(raw: string, format: string | null | undefined): string | null {
    return parseDate(raw, format);
}

/** A canonical `HH:mm` in the person's 12 or 24 hour form. */
export function formatLocalTime(canonical: string, format: '12h' | '24h' | null | undefined): string {
    return formatTime(canonical, format);
}

/** A time typed in either form, as `HH:mm`; '' when empty; null when it is not a time. */
export function parseLocalTime(raw: string, _format: '12h' | '24h' | null | undefined): string | null {
    return parseTime(raw);
}
