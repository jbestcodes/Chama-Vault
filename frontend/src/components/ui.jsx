// Shared building blocks. Styles live in src/index.css under "Shared components".
import { CircleAlert, CircleCheck, TriangleAlert, Inbox } from 'lucide-react';

export const money = (n) =>
  `KSh ${Number(n || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;

export const shortDate = (d) => {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
};

export function Page({ children, narrow }) {
  return (
    <main className="ui-page" style={narrow ? { maxWidth: 720 } : undefined}>
      {children}
    </main>
  );
}

export function PageHeader({ title, intro, actions }) {
  return (
    <header className="ui-page-header">
      <div>
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
      </div>
      {actions && <div className="ui-row">{actions}</div>}
    </header>
  );
}

export function Card({ title, intro, actions, children, style, id }) {
  return (
    <section className="ui-card" style={style} id={id}>
      {(title || actions) && (
        <div className="ui-card-title">
          <div>
            {title && <h2>{title}</h2>}
            {intro && <p>{intro}</p>}
          </div>
          {actions && <div className="ui-row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Button({ variant = 'primary', size, icon: Icon, children, className = '', ...rest }) {
  const cls = `ui-btn ui-btn-${variant}${size === 'sm' ? ' ui-btn-sm' : ''} ${className}`.trim();
  return (
    <button type="button" className={cls} {...rest}>
      {Icon && <Icon size={size === 'sm' ? 15 : 17} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Badge({ tone = 'neutral', icon: Icon, children }) {
  return (
    <span className={`ui-badge ui-badge-${tone}`}>
      {Icon && <Icon size={13} aria-hidden="true" />}
      {children}
    </span>
  );
}

const alertIcons = { ok: CircleCheck, danger: CircleAlert, warn: TriangleAlert };

export function Alert({ tone = 'ok', children, onClose }) {
  if (!children) return null;
  const Icon = alertIcons[tone] || CircleAlert;
  return (
    <div className={`ui-alert ui-alert-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <div style={{ flex: 1 }}>{children}</div>
      {onClose && (
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={onClose} aria-label="Dismiss">
          Close
        </button>
      )}
    </div>
  );
}

export function Field({ label, hint, htmlFor, children }) {
  return (
    <div className="ui-field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <span className="ui-hint">{hint}</span>}
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title, children }) {
  return (
    <div className="ui-empty">
      <Icon size={28} aria-hidden="true" />
      {title && <strong>{title}</strong>}
      {children && <div>{children}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading' }) {
  return (
    <div className="ui-empty" role="status" aria-live="polite">
      <div className="ui-spinner" style={{ margin: '0 auto 10px' }} />
      {label}
    </div>
  );
}

// Pulls a readable message out of an axios error.
export const errorText = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.error || err?.response?.data?.message || fallback;
