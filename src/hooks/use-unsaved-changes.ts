"use client";

import { useCallback, useEffect, useRef } from "react";

const MESSAGE = "You have unsaved changes. Leave this page and discard them?";

// Warns before leaving a page with unsaved changes:
// - reload, closing the tab or typing a URL: the browser's own prompt;
// - clicking an in-app link (sidebar, breadcrumb, any Next <Link>): a confirm,
//   checked in the capture phase so a cancel stops the client navigation.
// The browser Back button inside the app isn't caught (the App Router has no
// way to block it). Call `confirmLeave()` before navigating from code.
// `message` replaces the confirm text (e.g. while an upload is running).
export function useUnsavedChanges(dirty: boolean, message: string = MESSAGE) {
  const dirtyRef = useRef(dirty);
  const messageRef = useRef(message);
  useEffect(() => {
    dirtyRef.current = dirty;
    messageRef.current = message;
  }, [dirty, message]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = ""; // older browsers need it set
    };

    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab/window
      const anchor = (e.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return; // full unload: beforeunload asks
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      if (!window.confirm(messageRef.current)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  return useCallback(() => !dirtyRef.current || window.confirm(messageRef.current), []);
}
