import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { format } from 'date-fns';
import { adminApi } from '../../api/admin';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';

export default function AdminKycQueuePage() {
  const { data: docs, isLoading } = useQuery({ queryKey: ['admin', 'kyc-pending'], queryFn: adminApi.listPendingKyc });

  return (
    <div>
      <PageHeader title="KYC Approval Queue" />

      {isLoading && <Spinner />}
      {!isLoading && (!docs || docs.length === 0) && (
        <EmptyState icon={ShieldCheck} title="Queue is empty" body="No KYC documents are waiting for review." />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {docs?.map((doc) => (
          <div key={doc.id} className="ticket p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display font-semibold text-sm">{doc.user.fullName}</p>
                <p className="text-xs text-steel-500">{doc.user.phone}</p>
              </div>
              <span className="stamp stamp-amber">{doc.docType.replace('_', ' ')}</span>
            </div>
            {doc.last4 && <p className="font-mono text-xs text-steel-500 mt-2">•••• {doc.last4}</p>}
            <p className="text-xs text-steel-500 mt-2">Submitted {format(new Date(doc.createdAt), 'd MMM yyyy')}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
