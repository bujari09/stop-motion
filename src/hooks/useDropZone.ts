import { useCallback, useEffect, useRef, useState } from 'react';
import { extensionOf, isSupportedAudio, isSupportedImage, isSupportedVideo } from '@/utils/file';

export interface DropHandlers {
  onImages?: (files: File[]) => void;
  onAudio?: (files: File[]) => void;
  onVideo?: (file: File) => void;
  onProject?: (file: File) => void;
}

/**
 * Window-level drag & drop with content routing.
 *
 * A `.smproj`/`.json` opens a project, a video is decoded into frames, loose
 * images append frames and audio files become tracks — the user never has to
 * pick the right target first.
 */
export function useDropZone(handlers: DropHandlers) {
  const [isDragging, setIsDragging] = useState(false);
  const depth = useRef(0);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const handleFiles = useCallback((files: File[]) => {
    if (files.length === 0) return;

    const project = files.find((file) => {
      const ext = extensionOf(file.name);
      return ext === 'smproj' || (ext === 'json' && file.name.includes('smproj')) || ext === 'json';
    });
    const video = files.find((file) => isSupportedVideo(file.name));
    const images = files.filter((file) => isSupportedImage(file.name));
    const audio = files.filter((file) => isSupportedAudio(file.name));

    if (project) handlersRef.current.onProject?.(project);

    if (video) handlersRef.current.onVideo?.(video);
    if (images.length) handlersRef.current.onImages?.(images);
    if (audio.length) handlersRef.current.onAudio?.(audio);
  }, []);

  useEffect(() => {
    const onDragEnter = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      depth.current += 1;
      setIsDragging(true);
    };

    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };

    const onDragLeave = () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setIsDragging(false);
    };

    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.files?.length) return;
      event.preventDefault();
      depth.current = 0;
      setIsDragging(false);
      handleFiles(Array.from(event.dataTransfer.files));
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFiles]);

  return { isDragging };
}
