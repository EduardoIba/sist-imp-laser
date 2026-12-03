import { useEffect } from 'react';
import { toast } from 'sonner';

export function SonnerAlert({ message, type = 'error' }) {
  useEffect(() => {
    if (message) toast[type]?.(message);
  }, [message, type]);

  return null;
}
