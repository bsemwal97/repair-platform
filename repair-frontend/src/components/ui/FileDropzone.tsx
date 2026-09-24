import { useRef, useState } from 'react';
import { Upload, Loader2, CheckCircle2 } from 'lucide-react';
import { uploadApi, UploadCategory, UploadedFile } from '../../api/upload';

export function FileDropzone({
  category,
  accept = 'image/*',
  label,
  onUploaded,
}: {
  category: UploadCategory;
  accept?: string;
  label: string;
  onUploaded?: (file: UploadedFile) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    setDone(false);
    setProgress(0);
    try {
      const uploaded = await uploadApi.upload(file, category, setProgress);
      setDone(true);
      onUploaded?.(uploaded);
    } catch {
      setError('Upload failed. Please try a smaller file or check your connection.');
    } finally {
      setProgress(null);
    }
  }

  return (
    <div
      className="rounded-xl border-2 border-dashed border-steel-300 hover:border-ink transition-colors p-6 text-center cursor-pointer"
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />

      {progress !== null ? (
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-steel-500" />
          <p className="text-xs text-steel-500">Uploading… {progress}%</p>
        </div>
      ) : done ? (
        <div className="flex flex-col items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-circuit-500" />
          <p className="text-xs text-circuit-700 font-semibold">Uploaded</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <Upload className="h-5 w-5 text-steel-500" />
          <p className="text-xs font-semibold">{label}</p>
          <p className="text-[10px] text-steel-500">Click or drag a file here</p>
        </div>
      )}
      {error && <p className="text-[10px] text-signal-700 mt-2">{error}</p>}
    </div>
  );
}
