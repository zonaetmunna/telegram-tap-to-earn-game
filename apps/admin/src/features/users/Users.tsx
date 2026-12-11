import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type UsersPage } from '@/shared/api/client';

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

const PAGE_SIZE = 20;

export function Users() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const qc = useQueryClient();

  const q = useQuery<UsersPage>({
    queryKey: ['users', search, page, flaggedOnly],
    queryFn: () => api.users(search, page, flaggedOnly),
  });

  const mut = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: { isBanned?: boolean; balanceDelta?: number; clearFlags?: boolean };
    }) => api.updateUser(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });

  const rows = q.data?.items ?? [];
  const total = q.data?.total ?? 0;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Users</h1>
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="w-full max-w-xs rounded-lg border bg-background px-3 py-2"
          placeholder="Search name / username"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={flaggedOnly}
            onChange={(e) => {
              setFlaggedOnly(e.target.checked);
              setPage(0);
            }}
          />
          🚩 Flagged only
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-secondary text-left">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2">Balance</th>
              <th className="p-2">Earned</th>
              <th className="p-2">Refs</th>
              <th className="p-2">Status</th>
              <th className="p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="border-t">
                <td className="p-2">
                  {u.name}
                  {u.username && <span className="text-muted-foreground"> @{u.username}</span>}
                </td>
                <td className="p-2 tabular-nums">{fmt(u.balance)}</td>
                <td className="p-2 tabular-nums">{fmt(u.totalEarned)}</td>
                <td className="p-2">{u.referralCount}</td>
                <td className="space-x-1 whitespace-nowrap p-2">
                  {u.isBanned && <span className="text-destructive">Banned</span>}
                  {u.flagged && (
                    <span className="text-amber-600" title={(u.flagReasons ?? []).join(', ')}>
                      🚩 Flagged
                    </span>
                  )}
                  {!u.isBanned && !u.flagged && (
                    <span className="text-muted-foreground">Active</span>
                  )}
                </td>
                <td className="space-x-1 whitespace-nowrap p-2">
                  <button
                    type="button"
                    onClick={() => mut.mutate({ id: u.id, patch: { isBanned: !u.isBanned } })}
                    className="rounded bg-secondary px-2 py-1 text-xs"
                  >
                    {u.isBanned ? 'Unban' : 'Ban'}
                  </button>
                  {u.flagged && (
                    <button
                      type="button"
                      onClick={() => mut.mutate({ id: u.id, patch: { clearFlags: true } })}
                      className="rounded bg-secondary px-2 py-1 text-xs"
                    >
                      Clear flag
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => mut.mutate({ id: u.id, patch: { balanceDelta: 10000 } })}
                    className="rounded bg-secondary px-2 py-1 text-xs"
                  >
                    +10k
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          className="rounded bg-secondary px-3 py-1 disabled:opacity-40"
        >
          Prev
        </button>
        <span>
          Page {page + 1} · {total} total
        </span>
        <button
          type="button"
          disabled={(page + 1) * PAGE_SIZE >= total}
          onClick={() => setPage((p) => p + 1)}
          className="rounded bg-secondary px-3 py-1 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
