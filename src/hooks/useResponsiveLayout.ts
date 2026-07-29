import { useEffect } from 'react';
import { useUIStore } from '@/store/uiStore';

/**
 * Keeps the chrome usable on smaller viewports.
 *
 * The inspector and the tool panel are the first things to cost the preview its
 * room, so they fold away below their breakpoints and return once there is space
 * again. Only threshold *crossings* are acted on, so between two sizes the user
 * can still open or close a panel by hand without it being overridden.
 */

/** Below this width the right-hand inspector is folded away. */
const RIGHT_MIN = 1024;
/** Below this width the left-hand tool panel folds too. */
const LEFT_MIN = 768;

export function useResponsiveLayout(): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const sync = (wantLeft: boolean, wantRight: boolean) => {
      const ui = useUIStore.getState();
      if (ui.leftPanelOpen !== wantLeft) ui.toggleLeftPanel();
      if (ui.rightPanelOpen !== wantRight) ui.toggleRightPanel();
    };

    let prevLeft = window.innerWidth >= LEFT_MIN;
    let prevRight = window.innerWidth >= RIGHT_MIN;
    sync(prevLeft, prevRight);

    const onResize = () => {
      const width = window.innerWidth;
      const nowLeft = width >= LEFT_MIN;
      const nowRight = width >= RIGHT_MIN;
      if (nowLeft === prevLeft && nowRight === prevRight) return;
      prevLeft = nowLeft;
      prevRight = nowRight;
      sync(nowLeft, nowRight);
    };

    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
}
