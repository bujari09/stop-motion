import { Link } from 'react-router-dom';
import { Clapperboard } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-bg text-center">
      <Clapperboard className="size-10 text-faint" />
      <div>
        <h1 className="text-lg font-semibold text-fg">Page not found</h1>
        <p className="mt-1 text-sm text-faint">That route doesn’t exist in the studio.</p>
      </div>
      <Link
        to="/"
        className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:brightness-110"
      >
        Back to the editor
      </Link>
    </div>
  );
}
