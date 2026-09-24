import { useState, FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Wrench, Plus } from 'lucide-react';
import { contractorApi } from '../../api/contractor';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Input, Button } from '../../components/ui/Form';

export default function ContractorEquipmentPage() {
  const queryClient = useQueryClient();
  const { data: equipment, isLoading } = useQuery({ queryKey: ['contractor', 'equipment'], queryFn: contractorApi.listEquipment });
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [quantityTotal, setQuantityTotal] = useState('1');

  const createMutation = useMutation({
    mutationFn: () => contractorApi.createEquipment({ name, category: category || undefined, quantityTotal: Number(quantityTotal) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contractor', 'equipment'] });
      setShowForm(false);
      setName('');
      setCategory('');
      setQuantityTotal('1');
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) createMutation.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Equipment"
        action={
          <Button variant="accent" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-4 w-4" /> Add equipment
          </Button>
        }
      />

      {showForm && (
        <form onSubmit={handleSubmit} className="ticket p-5 mb-6 flex flex-wrap items-end gap-3">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Drill machine" className="min-w-[200px]" />
          <Input label="Category (optional)" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Power tools" />
          <Input
            label="Quantity"
            type="number"
            min={1}
            value={quantityTotal}
            onChange={(e) => setQuantityTotal(e.target.value)}
            className="w-24"
          />
          <Button type="submit" variant="accent" loading={createMutation.isPending}>
            Add
          </Button>
        </form>
      )}

      {isLoading && <Spinner />}
      {!isLoading && (!equipment || equipment.length === 0) && (
        <EmptyState icon={Wrench} title="No equipment tracked yet" body="Add tools and machinery to track what's available and what's on-site." />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {equipment?.map((item) => (
          <div key={item.id} className="ticket p-4">
            <p className="font-display font-semibold text-sm">{item.name}</p>
            {item.category && <p className="text-xs text-steel-500 mt-0.5">{item.category}</p>}
            <div className="mt-3 flex items-center justify-between">
              <span className="font-mono text-sm">
                {item.quantityAvailable} / {item.quantityTotal} available
              </span>
              {item.condition && <span className="stamp stamp-steel">{item.condition}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
