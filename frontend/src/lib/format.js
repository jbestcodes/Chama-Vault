// Formatting helpers shared by the pages

export const money = (n) =>
  `KSh ${Number(n || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;

export const shortDate = (d) => {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
};

// Pulls a readable message out of an axios error.
export const errorText = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.error || err?.response?.data?.message || fallback;
