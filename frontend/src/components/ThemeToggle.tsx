import { useEffect, useState } from 'react';
import { MoonIcon, SunIcon } from './Icons';

type Scheme = 'light' | 'dark';

function getSystemScheme(): Scheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function getStoredOverride(): Scheme | null {
  try {
    const val = window.localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function syncMeta(override: Scheme | null) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = override ?? 'light dark';
  }
}

export default function ThemeToggle() {
  const [override, setOverride] = useState<Scheme | null>(() =>
    typeof window !== 'undefined' ? getStoredOverride() : null,
  );
  const [systemScheme, setSystemScheme] = useState<Scheme>(() => getSystemScheme());

  useEffect(() => {
    syncMeta(override);
  }, [override]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener?.('change', onChange);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setOverride(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener?.('change', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const effectiveScheme: Scheme = override ?? systemScheme;
  const nextScheme: Scheme = effectiveScheme === 'dark' ? 'light' : 'dark';

  function handleToggle() {
    const currentSystem = getSystemScheme();
    const nextOverride = nextScheme === currentSystem ? null : nextScheme;
    setOverride(nextOverride);
    try {
      if (nextOverride === null) {
        window.localStorage.removeItem('color-scheme');
      } else {
        window.localStorage.setItem('color-scheme', nextOverride);
      }
    } catch {
      // Theme still applies in-memory even if localStorage is blocked
    }
  }

  const label =
    effectiveScheme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تیره';

  return (
    <button
      type="button"
      className="icon-toggle-btn"
      onClick={handleToggle}
      aria-label={label}
      title={label}
    >
      {effectiveScheme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
    </button>
  );
}
