import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6 border-2 border-dashed border-steel-100 rounded-xl">
      <div className="h-12 w-12 rounded-full bg-steel-50 flex items-center justify-center mb-4">
        <Icon className="h-6 w-6 text-steel-500" strokeWidth={1.75} />
      </div>
      <h3 className="font-display font-semibold text-base">{title}</h3>
      <p className="mt-1 text-sm text-steel-500 max-w-sm">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
