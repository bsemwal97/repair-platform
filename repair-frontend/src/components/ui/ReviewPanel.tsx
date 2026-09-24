import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { reviewApi } from '../../api/review';
import { Button } from './Form';

function StarRatingInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          aria-label={`${star} star${star > 1 ? 's' : ''}`}
        >
          <Star
            className={`h-7 w-7 transition-colors ${
              (hover || value) >= star ? 'fill-amber-500 text-amber-500' : 'text-steel-300'
            }`}
          />
        </button>
      ))}
    </div>
  );
}

export function ReviewPanel({ bookingId }: { bookingId: string }) {
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  const { data: existingReview, isLoading } = useQuery({
    queryKey: ['reviews', 'booking', bookingId],
    queryFn: () => reviewApi.getForBooking(bookingId),
  });

  const submitMutation = useMutation({
    mutationFn: () => reviewApi.submit(bookingId, rating, comment || undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reviews', 'booking', bookingId] }),
  });

  if (isLoading) return null;

  if (existingReview) {
    return (
      <div className="ticket p-6">
        <h2 className="font-display font-semibold text-base mb-3">Your review</h2>
        <div className="flex gap-1 mb-2">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className={`h-5 w-5 ${s <= existingReview.rating ? 'fill-amber-500 text-amber-500' : 'text-steel-300'}`}
            />
          ))}
        </div>
        {existingReview.comment && <p className="text-sm text-steel-700">{existingReview.comment}</p>}
      </div>
    );
  }

  return (
    <div className="ticket p-6">
      <h2 className="font-display font-semibold text-base mb-1">Rate this job</h2>
      <p className="text-sm text-steel-500 mb-4">Help other customers by sharing how it went.</p>
      <StarRatingInput value={rating} onChange={setRating} />
      <textarea
        className="input min-h-[72px] resize-none mt-4"
        placeholder="Share details of your experience (optional)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Button
        variant="accent"
        className="mt-3"
        onClick={() => submitMutation.mutate()}
        loading={submitMutation.isPending}
        disabled={rating === 0}
      >
        Submit review
      </Button>
      {submitMutation.isError && (
        <p className="text-xs text-signal-700 mt-2">Could not submit your review. Please try again.</p>
      )}
    </div>
  );
}
