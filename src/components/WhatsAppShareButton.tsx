import React, { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { SlipShareInfo, sharePackingSlipToWhatsApp } from '../utils/whatsappShare';

interface WhatsAppShareButtonProps {
  photoDataUrl: string | null | undefined;
  info: SlipShareInfo;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  compact?: boolean;
  fullWidth?: boolean;
}

export const WhatsAppShareButton: React.FC<WhatsAppShareButtonProps> = ({
  photoDataUrl,
  info,
  onNotify,
  compact = false,
  fullWidth = false,
}) => {
  const [sharing, setSharing] = useState(false);

  const handleShare = async () => {
    setSharing(true);
    try {
      const outcome = await sharePackingSlipToWhatsApp(photoDataUrl, info);
      if (outcome === 'shared') {
        onNotify?.('Packing Slip shared / சிலிப் பகிரப்பட்டது', 'success');
      } else if (outcome === 'fallback') {
        onNotify?.(
          'Slip image downloaded & WhatsApp opened — attach the image to send!',
          'info'
        );
      }
    } catch {
      onNotify?.('Unable to share packing slip image', 'error');
    } finally {
      setSharing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      disabled={sharing}
      className={`${
        fullWidth ? 'w-full' : ''
      } ${
        compact ? 'min-h-[42px] px-4 text-xs' : 'min-h-[50px] px-5 text-sm'
      } rounded-full bg-[#10b981] hover:bg-emerald-600 disabled:bg-emerald-300 text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition whitespace-nowrap`}
    >
      <MessageCircle className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
      <span>
        {sharing
          ? 'Preparing...'
          : compact
            ? 'WhatsApp / பகிர்'
            : 'Share to WhatsApp / WhatsApp-ல் பகிர்'}
      </span>
    </button>
  );
};
