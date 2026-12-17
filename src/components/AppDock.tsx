// NikNote — app-wide mobile dock for non-editor screens
import { useLocation } from 'react-router-dom';
import { MobileNavigation } from '@/components/mobile/MobilePrimitives';
import { useMobileAppearance } from '@/components/mobile/useMobileAppearance';

export function AppDock({ activeOverride }: { activeOverride?: string } = {}) {
  const { pathname } = useLocation();
  const { attributes } = useMobileAppearance();
  // Every dock destination needs a way back to itself, or arriving by URL
  // leaves the bar with nothing selected.
  const active = activeOverride ?? (
    pathname === '/account' || pathname.startsWith('/account-')
      ? 'profile'
      : pathname === '/notebooks' || pathname === '/notes' || pathname === '/trash'
        ? 'notes'
        : pathname === '/editor/new' || pathname === '/editor'
          ? 'create'
          : pathname === '/routine' || pathname === '/habit' || pathname === '/money' ||
              pathname === '/trackers' || pathname.startsWith('/history')
            ? 'track'
            : 'home');

  return (
    <div className="nn-mobile md:hidden" {...attributes} style={{ minHeight: 0 }}>
      <MobileNavigation active={active} />
    </div>
  );
}
