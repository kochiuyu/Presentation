import { useEffect, useState } from 'react';

export function useCopyLink(url: string) {
  const [result, setResult] = useState<'ready' | 'copied' | 'denied'>('ready');
  useEffect(() => setResult('ready'), [url]);
  useEffect(() => {
    if (result !== 'copied') return;
    const timeout = window.setTimeout(() => setResult('ready'), 2000);
    return () => window.clearTimeout(timeout);
  }, [result]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setResult('copied');
    } catch {
      setResult('denied');
    }
  };
  return { copied: result === 'copied', denied: result === 'denied', copy };
}
