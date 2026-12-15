'use client';

import { useEffect } from 'react';

const DEFAULT_VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover';

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    const input = el as HTMLInputElement;
    return input.type !== 'hidden' && input.type !== 'checkbox' && input.type !== 'radio' && input.type !== 'file';
  }
  return (el as HTMLElement).isContentEditable === true;
}

export default function MobileViewportGuard() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    if (!isTouchDevice) return;

    let blurTimer: number | null = null;
    let keyboardOpen = false;
    let baseHeight = window.visualViewport?.height ?? window.innerHeight;

    const resetViewportAndScroll = () => {
      const vv = window.visualViewport;

      // Snap stuck browser zoom back to 1.0 without permanently disabling user-scalable
      if (vv && vv.scale > 1.01) {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
        if (meta) {
          meta.setAttribute('content', `${DEFAULT_VIEWPORT}, maximum-scale=1`);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              meta.setAttribute('content', DEFAULT_VIEWPORT);
            });
          });
        }
      }

      // Clear any horizontal drift/crop left behind after keyboard dismissal
      if (window.scrollX !== 0) {
        window.scrollTo({ left: 0, top: window.scrollY, behavior: 'auto' });
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (isEditableElement(event.target as Element | null)) {
        baseHeight = Math.max(baseHeight, window.visualViewport?.height ?? window.innerHeight);
      }
    };

    const onFocusOut = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
      }
      blurTimer = window.setTimeout(() => {
        if (!isEditableElement(document.activeElement)) {
          keyboardOpen = false;
          resetViewportAndScroll();
        }
      }, 150);
    };

    const onViewportChange = () => {
      const vv = window.visualViewport;
      if (!vv) return;

      if (vv.height < baseHeight * 0.82) {
        keyboardOpen = true;
        return;
      }

      if (keyboardOpen && vv.height >= baseHeight * 0.94) {
        keyboardOpen = false;
        if (!isEditableElement(document.activeElement)) {
          resetViewportAndScroll();
        }
      } else if (!keyboardOpen && !isEditableElement(document.activeElement) && window.scrollX !== 0) {
        window.scrollTo({ left: 0, top: window.scrollY, behavior: 'auto' });
      }
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    window.visualViewport?.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('scroll', onViewportChange);

    return () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      window.visualViewport?.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('scroll', onViewportChange);
    };
  }, []);

  return null;
}
