import { useState, FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Trash2, Phone } from 'lucide-react';
import { safetyApi } from '../api/safety';
import { PageHeader } from '../components/layout/AppShell';
import { Input, Button } from '../components/ui/Form';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';

export default function TrustedContactsPage() {
  const queryClient = useQueryClient();
  const { data: contacts, isLoading } = useQuery({
    queryKey: ['safety', 'trusted-contacts'],
    queryFn: safetyApi.listTrustedContacts,
  });

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');

  const addMutation = useMutation({
    mutationFn: () => safetyApi.addTrustedContact(name, phone, relation || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['safety', 'trusted-contacts'] });
      setName('');
      setPhone('');
      setRelation('');
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => safetyApi.removeTrustedContact(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['safety', 'trusted-contacts'] }),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (name && /^[6-9]\d{9}$/.test(phone)) addMutation.mutate();
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="Trusted Contacts" />
      <p className="text-sm text-steel-500 -mt-4 mb-6">
        These contacts are notified automatically if you trigger an SOS during a job.
      </p>

      <form onSubmit={handleSubmit} className="ticket p-5 mb-6 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Priya Semwal" />
          <Input
            label="Phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="98765 43210"
          />
        </div>
        <Input label="Relation (optional)" value={relation} onChange={(e) => setRelation(e.target.value)} placeholder="Spouse, parent, friend..." />
        <Button type="submit" variant="accent" loading={addMutation.isPending}>
          <UserPlus className="h-4 w-4" /> Add contact
        </Button>
      </form>

      {isLoading && <Spinner />}
      {!isLoading && (!contacts || contacts.length === 0) && (
        <EmptyState icon={Phone} title="No trusted contacts yet" body="Add someone who should be alerted if you ever need help." />
      )}

      <div className="space-y-2">
        {contacts?.map((c) => (
          <div key={c.id} className="ticket p-4 flex items-center justify-between">
            <div>
              <p className="font-semibold text-sm">{c.name}</p>
              <p className="text-xs text-steel-500 font-mono">{c.phone}{c.relation ? ` · ${c.relation}` : ''}</p>
            </div>
            <button
              onClick={() => removeMutation.mutate(c.id)}
              className="p-2 text-steel-500 hover:text-signal-500"
              aria-label="Remove contact"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
