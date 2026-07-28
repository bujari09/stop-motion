import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Clapperboard } from 'lucide-react';
import { useBootstrap } from '@/hooks/useBootstrap';
import { EditorPage } from '@/pages/EditorPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { Toaster } from '@/components/ui';

/** Splash shown while assets are restored from IndexedDB. */
function BootScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-bg">
      <span className="flex size-11 animate-pulse items-center justify-center rounded-lg bg-accent text-accent-fg">
        <Clapperboard className="size-5" />
      </span>
      <p className="text-xs text-faint">Restoring your workspace…</p>
    </div>
  );
}

export function App() {
  const { ready } = useBootstrap();

  return (
    <BrowserRouter>
      {ready ? (
        <Routes>
          <Route path="/" element={<EditorPage />} />
          <Route path="/editor" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      ) : (
        <BootScreen />
      )}
      <Toaster />
    </BrowserRouter>
  );
}
