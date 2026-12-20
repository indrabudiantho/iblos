const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
});

const wibDateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'medium',
  timeStyle: 'short',
});

/**
 * Formats a fixed-point monetary string as Indonesian Rupiah for display only.
 * Never performs arithmetic on the formatted number.
 */
export function formatIdrDisplay(amountString: string): string {
  const numericDisplay = Number(amountString);
  if (Number.isNaN(numericDisplay)) {
    return 'Rp 0';
  }
  return idrFormatter.format(numericDisplay);
}

/**
 * Formats an ISO timestamp string in Asia/Jakarta (WIB).
 */
export function formatWibTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return `${wibDateTimeFormatter.format(date)} WIB`;
}
