import { useEffect, useState } from 'react';
import type { AssetId } from '@/types';
import { thumbnails } from '@/services/thumbnails';

/**
 * Lazily resolves a timeline thumbnail.
 *
 * `enabled` is driven by the timeline's viewport observer, so off-screen cards
 * never decode an image. Cache hits resolve synchronously on first render,
 * which keeps scrolling free of flashes.
 */
export function useThumbnail(assetId: AssetId | null, enabled = true): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    assetId ? thumbnails.peek(assetId) : null,
  );

  useEffect(() => {
    if (!assetId) {
      setUrl(null);
      return;
    }

    const cached = thumbnails.peek(assetId);
    if (cached) {
      setUrl(cached);
      return;
    }

    if (!enabled) return;

    let active = true;
    void thumbnails.get(assetId).then((result) => {
      if (active) setUrl(result);
    });

    return () => {
      active = false;
    };
  }, [assetId, enabled]);

  return url;
}
