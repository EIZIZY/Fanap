import { CheckIcon } from './Icons';

interface Props {
  message: string | null;
}

export default function Toast({ message }: Props) {
  if (!message) return null;
  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="true">
      <div className="toast-item" role="status">
        <CheckIcon size={13} className="toast-icon" />
        <span>{message}</span>
      </div>
    </div>
  );
}
