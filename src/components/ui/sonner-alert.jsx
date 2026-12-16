import { useEffect } from 'react';
import { toast } from 'sonner';
import { repairMojibake } from '@/shared/text/repairMojibake.js';

export function SonnerAlert({ message, type = 'error' }) {
  useEffect(() => {
    if (message) toast[type]?.(repairMojibake(message));
  }, [message, type]);

  return null;
}
