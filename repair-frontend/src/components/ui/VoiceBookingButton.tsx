import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Mic, Square, Loader2, Sparkles } from 'lucide-react';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { uploadApi } from '../../api/upload';
import { aiApi, VoiceBookingDraft } from '../../api/ai';
import { Modal } from './Modal';
import { Button } from './Form';

export function VoiceBookingButton({ onDraft }: { onDraft: (draft: VoiceBookingDraft) => void }) {
  const [open, setOpen] = useState(false);
  const recorder = useVoiceRecorder();

  const processMutation = useMutation({
    mutationFn: async (blob: Blob) => {
      const file = new File([blob], 'voice-booking.webm', { type: 'audio/webm' });
      const uploaded = await uploadApi.upload(file, 'VOICE_BOOKING');
      return aiApi.voiceBooking(uploaded.url);
    },
    onSuccess: (draft) => {
      onDraft(draft);
      setOpen(false);
      recorder.reset();
    },
  });

  function handleClose() {
    if (recorder.recording) recorder.stop();
    recorder.reset();
    setOpen(false);
  }

  return (
    <>
      <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>
        <Mic className="h-4 w-4" /> Describe by voice
      </button>

      <Modal open={open} onClose={handleClose} title="Describe your job by voice">
        <p className="text-sm text-steel-500 mb-5">
          Record a short message describing what's broken. Our assistant will fill in the booking details for you.
        </p>

        <div className="flex flex-col items-center gap-4">
          {!recorder.audioBlob && (
            <button
              onClick={recorder.recording ? recorder.stop : recorder.start}
              className={`h-16 w-16 rounded-full flex items-center justify-center transition-colors ${
                recorder.recording ? 'bg-signal-500 animate-pulse' : 'bg-ink hover:bg-ink-700'
              }`}
              aria-label={recorder.recording ? 'Stop recording' : 'Start recording'}
            >
              {recorder.recording ? (
                <Square className="h-6 w-6 text-white" />
              ) : (
                <Mic className="h-6 w-6 text-amber-500" />
              )}
            </button>
          )}
          <p className="text-xs text-steel-500">
            {recorder.recording ? 'Recording… tap to stop' : recorder.audioBlob ? 'Recording ready' : 'Tap to start recording'}
          </p>

          {recorder.error && <p className="text-xs text-signal-700">{recorder.error}</p>}

          {recorder.audioBlob && (
            <div className="w-full space-y-3">
              <audio controls src={URL.createObjectURL(recorder.audioBlob)} className="w-full" />
              <div className="flex gap-2">
                <Button
                  variant="accent"
                  className="flex-1"
                  onClick={() => processMutation.mutate(recorder.audioBlob!)}
                  loading={processMutation.isPending}
                >
                  {processMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Processing
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Use this recording
                    </>
                  )}
                </Button>
                <Button variant="ghost" onClick={recorder.reset}>
                  Re-record
                </Button>
              </div>
              {processMutation.isError && (
                <p className="text-xs text-signal-700">Could not process the recording. Please try again.</p>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
