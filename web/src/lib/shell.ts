/** What differs inside the iPhone app, which is a full-screen window with no address bar, back button or downloads. */
export const inApp = navigator.userAgent.includes('VamiraApp');
export const CONNECT_SCREEN = 'capacitor://localhost/?change=1';

/** The clock and battery follow the theme chosen in Vamira, which can differ from the phone's. */
export function matchStatusBar(theme: string) {
  const native = (window as any).Capacitor;
  if (inApp && native?.nativePromise) void native.nativePromise('SystemBars', 'setStyle', { style: theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
}
