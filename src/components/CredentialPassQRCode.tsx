import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { apiService, type CredentialPassType } from '@/services/apiService';
import { buildVerificationUrl } from '@/utils/qrGenerator';
import { QRCodeImage } from '@/components/QRCodeImage';

export function CredentialPassQRCode({ voterId, passType, size, alt, className }: { voterId: string; passType: CredentialPassType; size: number; alt: string; className?: string }) {
  const [passUrl, setPassUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiService.issueCredentialPass(voterId, passType)
      .then(token => {
        if (active) setPassUrl(buildVerificationUrl(`/pass/${encodeURIComponent(token)}`, {}));
      })
      .catch(issueError => {
        console.error('Unable to issue credential pass', issueError);
        if (active) setError('QR pass unavailable');
      });
    return () => { active = false; };
  }, [voterId, passType]);

  if (error) return <p className="text-xs text-destructive">{error}. Ask an election administrator to refresh the pass.</p>;
  if (!passUrl) return <div className="grid place-items-center rounded-lg border border-border bg-muted/30" style={{ width: size, height: size }}><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  return <QRCodeImage value={passUrl} size={size} alt={alt} className={className} />;
}
