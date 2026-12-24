import { useState, useSyncExternalStore } from 'react';

const KEY = 'pitch.sidebar';
// Same width as the "tablet" screen size: below it the sidebar starts as icons only.
const MEDIUM_SCREEN = '(max-width: 1050px)';

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

function readSaved(): boolean {
  try {
    return window.localStorage.getItem(KEY) === 'collapsed';
  } catch {
    return false; // storage blocked: start open
  }
}

function save(collapsed: boolean) {
  try {
    window.localStorage.setItem(KEY, collapsed ? 'collapsed' : 'expanded');
  } catch {
    // storage blocked: the choice lasts until the page reloads
  }
}

// Wide screens remember the visitor's choice. Medium screens always start with icons only,
// and opening the sidebar there lasts until the next visit.
export function useSidebarCollapsed() {
  const medium = useMediaQuery(MEDIUM_SCREEN);
  const [savedCollapsed, setSavedCollapsed] = useState(readSaved);
  const [openOnMedium, setOpenOnMedium] = useState(false);
  const collapsed = medium ? !openOnMedium : savedCollapsed;

  const toggle = () => {
    if (medium) {
      setOpenOnMedium(!openOnMedium);
      return;
    }
    setSavedCollapsed(!savedCollapsed);
    save(!savedCollapsed);
  };

  return { collapsed, toggle };
}
