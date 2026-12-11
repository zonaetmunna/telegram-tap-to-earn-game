import { useState, type FormEvent } from 'react';
import { api } from '@/shared/api/client';
import { useAuth } from '@/features/auth/auth.store';

export function Login() {
  const login = useAuth((s) => s.login);
  const [email, setEmail] = useState('admin@tap.local');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api.login(email, password);
      login(r.token);
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-svh place-items-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-2xl border bg-card p-6">
        <h1 className="text-xl font-bold">🎮 Tap Admin</h1>
        {err && (
          <div className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive">{err}</div>
        )}
        <input
          className="w-full rounded-lg border bg-background px-3 py-2"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="w-full rounded-lg border bg-background px-3 py-2"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? '…' : 'Log in'}
        </button>
        <p className="text-center text-xs text-muted-foreground">
          default: admin@tap.local / admin12345
        </p>
      </form>
    </div>
  );
}
