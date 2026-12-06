import { useEffect, useState } from 'react';
import { generateQRDataURL } from '@/utils/qrGenerator';

type QRCodeImageProps = {
  value: string;
  size?: number;
  alt: string;
  className?: string;
};

/** A real QR image, generated locally without sending credential data away. */
export function QRCodeImage({ value, size = 200, alt, className }: QRCodeImageProps) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let active = true;
    setSrc('');
    generateQRDataURL(value, size)
      .then(dataUrl => {
        if (active) setSrc(dataUrl);
      })
      .catch(error => console.error('Unable to generate QR code', error));
    return () => { active = false; };
  }, [value, size]);

  if (!src) {
    return <div aria-label="Generating QR code" className={`animate-pulse bg-muted ${className || ''}`} style={{ width: size, height: size }} />;
  }

  return <img src={src} width={size} height={size} alt={alt} className={className} />;
}
