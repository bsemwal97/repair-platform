import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Zap, Droplets, Hammer, Wind, Paintbrush, Wrench } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { aiApi, CostEstimate, VoiceBookingDraft } from '../../api/ai';
import { bookingApi } from '../../api/booking';
import { PageHeader } from '../../components/layout/AppShell';
import { Input, Select, Button } from '../../components/ui/Form';
import { VoiceBookingButton } from '../../components/ui/VoiceBookingButton';
import { BookingType, PricingType } from '../../types';

const categories = [
  { label: 'Electrician', icon: Zap },
  { label: 'Plumber', icon: Droplets },
  { label: 'Carpenter', icon: Hammer },
  { label: 'AC Technician', icon: Wind },
  { label: 'Painter', icon: Paintbrush },
  { label: 'Other', icon: Wrench },
];

export default function NewBookingPage() {
  const navigate = useNavigate();
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<BookingType>('INSTANT');
  const [pricingType, setPricingType] = useState<PricingType>('HOURLY');
  const [materialIncluded, setMaterialIncluded] = useState(false);
  const [addressText, setAddressText] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [estimate, setEstimate] = useState<CostEstimate | null>(null);
  const [estimatedCost, setEstimatedCost] = useState<number | ''>('');
  const [voiceConfidence, setVoiceConfidence] = useState<number | null>(null);

  const estimateMutation = useMutation({
    mutationFn: () => aiApi.estimateCost({ category, description, pricingType }),
    onSuccess: (data) => {
      setEstimate(data);
      setEstimatedCost(Math.round((data.minCost + data.maxCost) / 2));
    },
  });

  const createMutation = useMutation({
    mutationFn: bookingApi.create,
    onSuccess: (booking) => navigate(`/app/bookings/${booking.id}`),
  });

  function applyVoiceDraft(draft: VoiceBookingDraft) {
    setCategory(draft.category);
    setDescription(draft.description);
    setType(draft.type);
    setPricingType(draft.pricingType);
    setVoiceConfidence(draft.confidence);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!category || !addressText || !estimatedCost) return;
    createMutation.mutate({
      category,
      type,
      pricingType,
      materialIncluded,
      addressText,
      estimatedCost: Number(estimatedCost),
      scheduledAt: type === 'SCHEDULED' && scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
    });
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Book a service" action={<VoiceBookingButton onDraft={applyVoiceDraft} />} />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="label">Category</label>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {categories.map(({ label, icon: Icon }) => (
              <button
                type="button"
                key={label}
                onClick={() => setCategory(label)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border-2 py-3 text-center transition-colors ${
                  category === label ? 'border-ink bg-ink text-canvas' : 'border-steel-100 bg-white hover:border-steel-300'
                }`}
              >
                <Icon className={`h-5 w-5 ${category === label ? 'text-amber-500' : 'text-steel-500'}`} />
                <span className="text-xs font-semibold">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Describe the job</label>
          {voiceConfidence !== null && voiceConfidence < 0.6 && (
            <p className="text-xs text-amber-700 mb-2">
              We filled this in from your recording, but weren't fully confident — please double-check it.
            </p>
          )}
          <textarea
            className="input min-h-[96px] resize-none"
            placeholder="e.g. Ceiling fan not spinning and MCB trips when I switch it on"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select label="When" value={type} onChange={(e) => setType(e.target.value as BookingType)}>
            <option value="INSTANT">As soon as possible</option>
            <option value="SCHEDULED">Schedule for later</option>
            <option value="EMERGENCY">Emergency</option>
          </Select>
          <Select label="Pricing" value={pricingType} onChange={(e) => setPricingType(e.target.value as PricingType)}>
            <option value="HOURLY">Hourly</option>
            <option value="DAILY">Daily</option>
            <option value="PROJECT_BASED">Project-based</option>
          </Select>
        </div>

        {type === 'SCHEDULED' && (
          <Input
            label="Date & time"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
        )}

        <Input
          label="Address"
          placeholder="Flat, street, landmark, city"
          value={addressText}
          onChange={(e) => setAddressText(e.target.value)}
        />

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={materialIncluded}
            onChange={(e) => setMaterialIncluded(e.target.checked)}
            className="h-4 w-4 rounded border-steel-300 text-ink focus:ring-ink"
          />
          Ask the worker to bring materials
        </label>

        <div className="ticket p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-600" />
              <span className="font-display font-semibold text-sm">AI cost estimate</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => estimateMutation.mutate()}
              loading={estimateMutation.isPending}
              disabled={!category || description.length < 10}
            >
              Estimate
            </Button>
          </div>
          {estimate && (
            <p className="mt-3 text-sm text-steel-700">
              Typical range:{' '}
              <span className="font-mono font-semibold">
                ₹{estimate.minCost} – ₹{estimate.maxCost}
              </span>
              <br />
              <span className="text-steel-500">{estimate.reasoning}</span>
            </p>
          )}
          <div className="mt-4">
            <Input
              label="Your budget (final estimate sent to worker)"
              type="number"
              min={0}
              value={estimatedCost}
              onChange={(e) => setEstimatedCost(e.target.value === '' ? '' : Number(e.target.value))}
            />
          </div>
        </div>

        {createMutation.isError && (
          <div className="rounded-lg bg-signal-50 border border-signal-500/30 px-3.5 py-2.5 text-sm text-signal-700">
            Could not create the booking. Please check the form and try again.
          </div>
        )}

        <Button type="submit" variant="accent" className="w-full" loading={createMutation.isPending}>
          Confirm booking
        </Button>
      </form>
    </div>
  );
}
