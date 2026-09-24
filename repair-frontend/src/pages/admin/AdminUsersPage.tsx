import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { PageHeader } from '../../components/layout/AppShell';
import { RowListSkeleton } from '../../components/ui/Skeleton';

export default function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const { data: users, isLoading } = useQuery({
    queryKey: ['admin', 'users', search],
    queryFn: () => adminApi.listUsers(search ? { search } : undefined),
  });

  return (
    <div>
      <PageHeader title="Users" />

      <div className="relative mb-6 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-steel-500" />
        <input
          className="input pl-9"
          placeholder="Search by name, phone, email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {isLoading && <RowListSkeleton />}

      <div className="ticket p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[480px]">
          <thead>
            <tr className="border-b border-steel-100 text-left text-xs uppercase tracking-wide text-steel-500">
              <th className="px-4 py-3 font-display font-semibold">Name</th>
              <th className="px-4 py-3 font-display font-semibold">Phone</th>
              <th className="px-4 py-3 font-display font-semibold">Role</th>
              <th className="px-4 py-3 font-display font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {users?.map((u) => (
              <tr key={u.id} className="border-b border-steel-50 last:border-0">
                <td className="px-4 py-3 font-medium">{u.fullName}</td>
                <td className="px-4 py-3 font-mono text-xs">{u.phone}</td>
                <td className="px-4 py-3">{u.role}</td>
                <td className="px-4 py-3">
                  <span
                    className={`stamp ${
                      u.status === 'ACTIVE' ? 'stamp-circuit' : u.status === 'SUSPENDED' ? 'stamp-amber' : 'stamp-signal'
                    }`}
                  >
                    {u.status.toLowerCase()}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
