import type { ReactNode } from 'react';
import { useBootstrap } from '@/features/auth/useBootstrap';
import { useTelegramTheme } from '@/shared/hooks/useTelegramTheme';
import { Shell } from '@/app/Shell';

function Center({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
      {children}
    </div>
  );
}

export default function App() {
  useTelegramTheme();
  const status = useBootstrap();
  if (status === 'loading') return <Center>Loading…</Center>;
  if (status === 'error') return <Center>Couldn’t connect. Is the API running on :4000?</Center>;
  return <Shell />;
}
