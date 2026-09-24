import { useState, FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, Plus, Trash2 } from 'lucide-react';
import { contractorApi } from '../../api/contractor';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Input, Button } from '../../components/ui/Form';

export default function ContractorTeamPage() {
  const queryClient = useQueryClient();
  const { data: team, isLoading } = useQuery({ queryKey: ['contractor', 'team'], queryFn: contractorApi.listTeam });
  const [showForm, setShowForm] = useState(false);
  const [workerId, setWorkerId] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [rateEdits, setRateEdits] = useState<Record<string, string>>({});

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['contractor', 'team'] });

  const addMutation = useMutation({
    mutationFn: () => contractorApi.addTeamMember(workerId, roleTitle || undefined),
    onSuccess: () => {
      invalidate();
      setShowForm(false);
      setWorkerId('');
      setRoleTitle('');
    },
  });

  const removeMutation = useMutation({
    mutationFn: (teamMemberId: string) => contractorApi.removeTeamMember(teamMemberId),
    onSuccess: invalidate,
  });

  const rateMutation = useMutation({
    mutationFn: ({ id, rate }: { id: string; rate: number }) => contractorApi.setPayRate(id, rate),
    onSuccess: invalidate,
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (workerId) addMutation.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Team"
        action={
          <Button variant="accent" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-4 w-4" /> Add member
          </Button>
        }
      />

      {showForm && (
        <form onSubmit={handleSubmit} className="ticket p-5 mb-6 flex flex-wrap items-end gap-3">
          <Input
            label="Worker user ID"
            value={workerId}
            onChange={(e) => setWorkerId(e.target.value)}
            placeholder="Paste worker's user ID"
            className="min-w-[240px]"
          />
          <Input
            label="Role title (optional)"
            value={roleTitle}
            onChange={(e) => setRoleTitle(e.target.value)}
            placeholder="e.g. Electrician Helper"
          />
          <Button type="submit" variant="accent" loading={addMutation.isPending}>
            Add to team
          </Button>
        </form>
      )}

      {isLoading && <Spinner />}
      {!isLoading && (!team || team.length === 0) && (
        <EmptyState icon={Users} title="No team members yet" body="Add workers to your crew to assign them to jobs and track attendance." />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {team?.map((member) => (
          <div key={member.id} className="ticket p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display font-semibold text-sm">{member.worker.fullName}</p>
                <p className="text-xs text-steel-500 mt-0.5">{member.roleTitle || 'Team member'}</p>
              </div>
              <button
                onClick={() => removeMutation.mutate(member.id)}
                className="p-1 text-steel-500 hover:text-signal-500"
                aria-label="Remove from team"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <p className="font-mono text-xs text-steel-500 mt-2">{member.worker.phone}</p>

            <div className="mt-3 pt-3 border-t border-dashed border-steel-100 flex items-end gap-2">
              <div className="flex-1">
                <label className="label !mb-1">Pay rate (₹/hr)</label>
                <input
                  type="number"
                  className="input !py-1.5 text-sm"
                  defaultValue={member.payRatePerHour ?? ''}
                  onChange={(e) => setRateEdits((r) => ({ ...r, [member.id]: e.target.value }))}
                  placeholder="e.g. 150"
                />
              </div>
              <Button
                variant="ghost"
                className="!py-1.5 !px-3 text-xs"
                loading={rateMutation.isPending && rateMutation.variables?.id === member.id}
                disabled={!rateEdits[member.id]}
                onClick={() => rateMutation.mutate({ id: member.id, rate: Number(rateEdits[member.id]) })}
              >
                Save
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
