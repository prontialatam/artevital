const measurementId = 'G-8HC8FWW4CB';
const consentKey = 'artevital-consent-v1';
const consentLifetime = 180 * 24 * 60 * 60 * 1000;
const disableKey = 'ga-disable-G-8HC8FWW4CB';

type AnalyticsWindow = Window & {
  dataLayer?: IArguments[];
  gtag?: (...args: unknown[]) => void;
  [disableKey]?: boolean;
};

export function initAnalytics(): void {
  const banner = document.querySelector<HTMLElement>('#analytics-consent');
  if (!banner) return;
  const analyticsWindow = window as AnalyticsWindow;
  let returnFocus: HTMLElement | null = null;

  const readChoice = (): boolean | null => {
    try {
      const saved = JSON.parse(localStorage.getItem(consentKey) ?? 'null');
      return typeof saved?.analytics === 'boolean' && Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now() ? saved.analytics : null;
    } catch { return null; }
  };

  const clearAnalyticsCookies = () => {
    const host = window.location.hostname;
    const domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`];
    document.cookie.split(';').forEach((cookie) => {
      const name = cookie.split('=')[0].trim();
      if (!/^_ga(?:_|$)/.test(name)) return;
      domains.forEach((domain) => {
        document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${domain ? `; Domain=${domain}` : ''}`;
      });
    });
  };

  const enableAnalytics = () => {
    if (document.getElementById('artevital-google-analytics')) return;
    analyticsWindow[disableKey] = false;
    analyticsWindow.dataLayer = analyticsWindow.dataLayer ?? [];
    analyticsWindow.gtag = function (...args: unknown[]) {
      // eslint-disable-next-line prefer-rest-params -- Match the documented gtag queue format.
      if (args.length) analyticsWindow.dataLayer?.push(arguments);
    };
    const gtag = analyticsWindow.gtag;
    gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', measurementId, { allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: 2 * 365 * 24 * 60 * 60, cookie_path: '/' });
    const script = document.createElement('script');
    script.id = 'artevital-google-analytics';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.append(script);
  };

  const choose = (analytics: boolean) => {
    try { localStorage.setItem(consentKey, JSON.stringify({ analytics, expiresAt: Date.now() + consentLifetime })); } catch { /* The choice still applies to this visit when storage is unavailable. */ }
    banner.hidden = true;
    returnFocus?.focus();
    if (analytics) enableAnalytics();
    else {
      analyticsWindow[disableKey] = true;
      clearAnalyticsCookies();
      if (document.getElementById('artevital-google-analytics')) window.location.reload();
    }
  };

  banner.querySelector<HTMLButtonElement>('[data-accept-analytics]')?.addEventListener('click', () => choose(true));
  banner.querySelector<HTMLButtonElement>('[data-reject-analytics]')?.addEventListener('click', () => choose(false));
  document.querySelectorAll<HTMLElement>('[data-open-consent]').forEach((button) => button.addEventListener('click', () => {
    returnFocus = button;
    banner.hidden = false;
    banner.querySelector<HTMLElement>('h2')?.focus();
  }));
  window.addEventListener('storage', (event) => { if (event.key === consentKey || event.key === null) window.location.reload(); });

  const choice = readChoice();
  banner.hidden = choice !== null;
  if (choice === true) enableAnalytics();
  else {
    analyticsWindow[disableKey] = true;
    clearAnalyticsCookies();
  }
}
