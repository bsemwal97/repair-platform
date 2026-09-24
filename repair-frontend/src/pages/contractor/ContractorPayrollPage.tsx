import { useState, FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { IndianRupee, Users } from 'lucide-react';
import { format } from 'date-fns';
import { contractorApi } from '../../api/contractor';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Input, Select, Button } from '../../components/ui/Form';

const payrollStampStyle: Record<string, string> = {
  PENDING: 'stamp-amber',
  PAID: 'stamp-circuit',
  VOID: 'stamp-signal',
};

export default function ContractorPayrollPage() {
  const queryClient = useQueryClient();
  const { data: team } = useQuery({ queryKey: ['contractor', 'team'], queryFn: contractorApi.listTeam });
  const { data: payroll, isLoading } = useQuery({ queryKey: ['contractor', 'payroll'], queryFn: contractorApi.listPayroll });

  const [teamMemberId, setTeamMemberId] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [bulkResult, setBulkResult] = useState<{ generatedCount: number; skippedCount: number } | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['contractor', 'payroll'] });

  const generateMutation = useMutation({
    mutationFn: () => contractorApi.generatePayroll(teamMemberId, periodStart, periodEnd),
    onSuccess: invalidate,
  });

  const bulkMutation = useMutation({
    mutationFn: () => contractorApi.generateBulkPayroll(periodStart, periodEnd),
    onSuccess: (result) => {
      setBulkResult(result);
      invalidate();
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: (id: string) => contractorApi.markPayrollPaid(id),
    onSuccess: invalidate,
  });

  function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (teamMemberId && periodStart && periodEnd) generateMutation.mutate();
  }

  return (
    <div>
      <PageHeader title="Payroll" />

      <form onSubmit={handleGenerate} className="ticket p-5 mb-6 space-y-3">
        <p className="text-xs font-display font-semibold uppercase tracking-wide text-steel-500">
          Generate payroll for a period
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select label="Team member" value={teamMemberId} onChange={(e) => setTeamMemberId(e.target.value)}>
            <option value="">Select…</option>
            {team?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.worker.fullName}
              </option>
            ))}
          </Select>
          <Input label="From" type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
          <Input label="To" type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="accent" loading={generateMutation.isPending} disabled={!teamMemberId || !periodStart || !periodEnd}>
            Generate for this member
          </Button>
          <Button
            type="button"
            variant="ghost"
            loading={bulkMutation.isPending}
            disabled={!periodStart || !periodEnd}
            onClick={() => bulkMutation.mutate()}
          >
            <Users className="h-4 w-4" /> Generate for whole team
          </Button>
        </div>
        {generateMutation.isError && (
          <p className="text-xs text-signal-700">
            Could not generate — check the member has attendance and a pay rate set for this period.
          </p>
        )}
        {bulkResult && (
          <p className="text-xs text-steel-500">
            Generated {bulkResult.generatedCount}, skipped {bulkResult.skippedCount} (no attendance, overlapping
            record, or no rate set).
          </p>
        )}
      </form>

      {isLoading && <Spinner />}
      {!isLoading && (!payroll || payroll.length === 0) && (
        <EmptyState icon={IndianRupee} title="No payroll records yet" body="Generate payroll above once your team has logged attendance." />
      )}

      <div className="space-y-2">
        {payroll?.map((p) => (
          <div key={p.id} className="ticket p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="font-semibold text-sm">{p.teamMember?.worker.fullName ?? 'Team member'}</p>
              <p className="text-xs text-steel-500 font-mono">
                {format(new Date(p.periodStart), 'd MMM')} – {format(new Date(p.periodEnd), 'd MMM')} · {p.totalHours}h ×
                ₹{p.ratePerHour}
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-mono font-semibold">₹{p.amount}</span>
              <span className={`stamp ${payrollStampStyle[p.status]}`}>{p.status.toLowerCase()}</span>
              {p.status === 'PENDING' && (
                <Button variant="ghost" className="!py-1.5 !px-3 text-xs" onClick={() => markPaidMutation.mutate(p.id)}>
                  Mark paid
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
