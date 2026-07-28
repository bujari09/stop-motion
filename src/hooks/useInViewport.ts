import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Reports whether an element is (nearly) visible inside a scroll container.
 * Timeline cards use it to defer thumbnail decoding until they matter.
 */
export function useInViewport<T extends HTMLElement>(
  rootMargin = '300px',
): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            // Once decoded the thumbnail is cached — no need to keep watching.
            observer.disconnect();
          }
        }
      },
      { rootMargin },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [rootMargin]);

  return [ref, visible];
}
