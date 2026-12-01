import { useEffect, useState } from 'react';

export function useLoginScreen({ busy, retryAt }) {
  const [visible, setVisible] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!retryAt) {
      setSeconds(0);
      return undefined;
    }
    const update = () => setSeconds(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [retryAt]);

  return {
    visible,
    togglePasswordVisibility: () => setVisible((current) => !current),
    seconds,
    locked: Boolean(retryAt),
    submitText: busy
      ? 'Entrando…'
      : retryAt
        ? 'Aguarde para tentar novamente'
        : 'Entrar',
  };
}
