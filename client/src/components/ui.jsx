// Small reusable UI building blocks (Tailwind).
import { LoaderCircle } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 shadow-sm',
  secondary: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'text-red-600 hover:bg-red-50',
};

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, children, className = '', ...props }) {
  const sizes = { sm: 'px-2.5 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-5 py-3 text-base' };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${VARIANTS[variant]} ${sizes[size]} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

export function Card({ className = '', children, ...props }) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`} {...props}>
      {children}
    </div>
  );
}

const BADGES = {
  high: 'bg-red-100 text-red-700 ring-red-200',
  medium: 'bg-amber-100 text-amber-800 ring-amber-200',
  low: 'bg-emerald-100 text-emerald-700 ring-emerald-200',
  info: 'bg-sky-100 text-sky-700 ring-sky-200',
  neutral: 'bg-slate-100 text-slate-600 ring-slate-200',
  brand: 'bg-brand-100 text-brand-800 ring-brand-200',
};

export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${BADGES[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function Tabs({ tabs, active, onChange, className = '' }) {
  return (
    <div role="tablist" className={`flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 scroll-thin ${className}`}>
      {tabs.map(({ id, label, icon: Icon, count }) => (
        <button
          key={id}
          role="tab"
          data-tab={id}
          aria-selected={active === id}
          onClick={() => onChange(id)}
          className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
            active === id ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          {Icon && <Icon className="h-4 w-4" />}
          {label}
          {count != null && <span className="rounded-full bg-slate-200 px-1.5 text-[10px] text-slate-600">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented({ options, value, onChange, size = 'sm' }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          data-seg={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 ${size === 'sm' ? 'py-1 text-xs' : 'py-1.5 text-sm'} font-medium transition ${
            value === o.value ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          } ${o.urdu ? 'urdu-inline' : ''}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = 'info', icon: Icon, children, className = '' }) {
  const tones = {
    info: 'bg-sky-50 text-sky-800 border-sky-200',
    warn: 'bg-amber-50 text-amber-900 border-amber-200',
    error: 'bg-red-50 text-red-800 border-red-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${tones[tone]} ${className}`}>
      {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-slate-500">
      {Icon && <Icon className="h-8 w-8 text-slate-300" />}
      <p className="font-medium text-slate-600">{title}</p>
      {children && <div className="max-w-sm text-sm">{children}</div>}
    </div>
  );
}
