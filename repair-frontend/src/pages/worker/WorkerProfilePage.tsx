import { useState, useEffect, FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Star, Image as ImageIcon } from 'lucide-react';
import { workerApi } from '../../api/worker';
import { kycApi } from '../../api/kyc';
import { reviewApi } from '../../api/review';
import { PageHeader } from '../../components/layout/AppShell';
import { Input, Select, Button } from '../../components/ui/Form';
import { KycStamp } from '../../components/ui/Ticket';
import { Spinner } from '../../components/ui/Spinner';
import { FileDropzone } from '../../components/ui/FileDropzone';

const docTypes = [
  { value: 'AADHAAR', label: 'Aadhaar Card' },
  { value: 'PAN', label: 'PAN Card' },
  { value: 'TRADE_CERTIFICATE', label: 'Trade Certificate' },
  { value: 'ADDRESS_PROOF', label: 'Address Proof' },
];

export default function WorkerProfilePage() {
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useQuery({ queryKey: ['worker', 'me'], queryFn: workerApi.getMyProfile });
  const { data: kycDocs } = useQuery({ queryKey: ['kyc', 'me'], queryFn: kycApi.listMine });
  const { data: reviews } = useQuery({
    queryKey: ['reviews', 'worker', profile?.userId],
    queryFn: () => reviewApi.listForWorker(profile!.userId),
    enabled: !!profile?.userId,
  });

  const [bio, setBio] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [serviceRadiusKm, setServiceRadiusKm] = useState('5');
  const [isAvailable, setIsAvailable] = useState(true);

  const [docType, setDocType] = useState('AADHAAR');
  const [docValue, setDocValue] = useState('');
  const [scanUrl, setScanUrl] = useState<string | undefined>();

  useEffect(() => {
    if (profile) {
      setBio(profile.bio ?? '');
      setHourlyRate(profile.hourlyRate ? String(profile.hourlyRate) : '');
      setServiceRadiusKm(String(profile.serviceRadiusKm));
      setIsAvailable(profile.isAvailable);
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: workerApi.updateMyProfile,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['worker', 'me'] }),
  });

  const kycMutation = useMutation({
    mutationFn: () => kycApi.submit(docType, docValue, scanUrl),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kyc', 'me'] });
      setDocValue('');
      setScanUrl(undefined);
    },
  });

  const portfolioMutation = useMutation({
    mutationFn: (url: string) => workerApi.addPortfolioItem('IMAGE', url),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['worker', 'me'] }),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    updateMutation.mutate({
      bio,
      hourlyRate: hourlyRate ? Number(hourlyRate) : undefined,
      serviceRadiusKm: Number(serviceRadiusKm),
      isAvailable,
    });
  }

  function handleKycSubmit(e: FormEvent) {
    e.preventDefault();
    if (docValue.trim().length >= 4) kycMutation.mutate();
  }

  if (isLoading) return <Spinner />;

  return (
    <div className="max-w-xl">
      <PageHeader title="My Profile" />

      <div className="ticket p-5 mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs text-steel-500">Verification status</p>
          <div className="mt-1.5">{profile && <KycStamp status={profile.kycStatus} />}</div>
        </div>
        <div className="flex items-center gap-1.5 text-sm">
          <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
          <span className="font-mono font-semibold">{profile?.ratingAvg?.toFixed(1) ?? '—'}</span>
          <span className="text-steel-500">({profile?.ratingCount ?? 0})</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Bio</label>
          <textarea
            className="input min-h-[80px] resize-none"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell customers about your experience"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Hourly rate (₹)"
            type="number"
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
          />
          <Input
            label="Service radius (km)"
            type="number"
            value={serviceRadiusKm}
            onChange={(e) => setServiceRadiusKm(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isAvailable}
            onChange={(e) => setIsAvailable(e.target.checked)}
            className="h-4 w-4 rounded border-steel-300 text-ink focus:ring-ink"
          />
          Available for new jobs
        </label>
        <Button type="submit" variant="accent" loading={updateMutation.isPending}>
          Save changes
        </Button>
      </form>

      {/* KYC */}
      <div className="mt-10">
        <h2 className="font-display font-semibold text-lg mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-amber-600" /> KYC Documents
        </h2>

        <div className="space-y-2 mb-6">
          {kycDocs?.length ? (
            kycDocs.map((doc) => (
              <div key={doc.id} className="ticket p-4 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm">{doc.docType.replace('_', ' ')}</p>
                  {doc.last4 && <p className="font-mono text-xs text-steel-500">•••• {doc.last4}</p>}
                  {doc.rejectionReason && (
                    <p className="text-xs text-signal-700 mt-0.5">{doc.rejectionReason}</p>
                  )}
                </div>
                <KycStamp status={doc.status} />
              </div>
            ))
          ) : (
            <p className="text-sm text-steel-500">
              No documents submitted yet. Submit Aadhaar and PAN to get verified and start receiving job matches.
            </p>
          )}
        </div>

        <form onSubmit={handleKycSubmit} className="ticket p-5 space-y-3">
          <p className="text-xs font-display font-semibold uppercase tracking-wide text-steel-500">
            Submit a document
          </p>
          <Select label="Document type" value={docType} onChange={(e) => setDocType(e.target.value)}>
            {docTypes.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </Select>
          <Input
            label="Document number"
            value={docValue}
            onChange={(e) => setDocValue(e.target.value)}
            placeholder="Enter the number exactly as printed"
          />
          <div>
            <label className="label">Scan / photo (optional)</label>
            <FileDropzone category="KYC_SCAN" label="Upload a scan" onUploaded={(f) => setScanUrl(f.url)} />
            {scanUrl && <p className="text-xs text-circuit-700 mt-1">Scan attached</p>}
          </div>
          <Button type="submit" variant="accent" loading={kycMutation.isPending} disabled={docValue.trim().length < 4}>
            Submit for review
          </Button>
          {kycMutation.isError && (
            <p className="text-xs text-signal-700">Could not submit. Check the number and try again.</p>
          )}
        </form>
      </div>

      {/* Portfolio */}
      <div className="mt-10">
        <h2 className="font-display font-semibold text-lg mb-4 flex items-center gap-2">
          <ImageIcon className="h-5 w-5 text-amber-600" /> Portfolio
        </h2>
        <p className="text-sm text-steel-500 mb-3">Show customers your past work.</p>
        <div className="grid grid-cols-3 gap-3">
          {profile?.portfolioImages?.map((url) => (
            <div key={url} className="aspect-square rounded-lg bg-steel-50 overflow-hidden">
              <img src={url} alt="Portfolio" className="w-full h-full object-cover" />
            </div>
          ))}
          <FileDropzone
            category="PORTFOLIO_IMAGE"
            label="Add photo"
            onUploaded={(file) => portfolioMutation.mutate(file.url)}
          />
        </div>
      </div>

      {/* Reviews */}
      <div className="mt-10">
        <h2 className="font-display font-semibold text-lg mb-4 flex items-center gap-2">
          <Star className="h-5 w-5 text-amber-600" /> Reviews
        </h2>
        {!reviews || reviews.length === 0 ? (
          <p className="text-sm text-steel-500">No reviews yet — they'll appear here after your first completed job.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r.id} className="ticket p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{r.customer?.fullName ?? 'Customer'}</span>
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3.5 w-3.5 ${s <= r.rating ? 'fill-amber-500 text-amber-500' : 'text-steel-300'}`}
                      />
                    ))}
                  </div>
                </div>
                {r.comment && <p className="text-sm text-steel-700 mt-1.5">{r.comment}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
