import React, { useEffect, useRef, useState } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, MessageCircle } from 'lucide-react';

interface PhotoViewerModalProps {
  src: string | null;
  caption?: string;
  onClose: () => void;
  onShareWhatsApp?: () => void;
}

export const PhotoViewerModal: React.FC<PhotoViewerModalProps> = ({
  src,
  caption,
  onClose,
  onShareWhatsApp,
}) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    if (src) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
      setDragging(false);
    }
  }, [src]);

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') setScale((s) => Math.min(5, +(s + 0.5).toFixed(2)));
      if (e.key === '-') {
        setScale((s) => {
          const next = Math.max(1, +(s - 0.5).toFixed(2));
          if (next === 1) setOffset({ x: 0, y: 0 });
          return next;
        });
      }
      if (e.key === '0') {
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  const zoomIn = () => setScale((s) => Math.min(5, +(s + 0.5).toFixed(2)));

  const zoomOut = () =>
    setScale((s) => {
      const next = Math.max(1, +(s - 0.5).toFixed(2));
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });

  const resetView = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scale <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: dragStartRef.current.origX + dx,
      y: dragStartRef.current.origY + dy,
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleDoubleClick = () => {
    if (scale > 1) {
      resetView();
    } else {
      setScale(2.5);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0f172a]/95 no-print select-none"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#0f172a] border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="text-sm font-bold text-white truncate">
            {caption || 'Packing Slip Photo / சிலிப் புகைப்படம்'}
          </div>
          <div className="text-[11px] text-emerald-400">
            Double-tap to zoom · Drag to pan when zoomed
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[42px] min-w-[42px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0"
          aria-label="Close full-screen viewer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Pan & Zoom Stage */}
      <div
        className={`flex-1 overflow-hidden flex items-center justify-center p-2 touch-none ${
          scale > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
      >
        <img
          src={src}
          alt={caption || 'Full-screen packing slip'}
          draggable={false}
          className="max-h-full max-w-full object-contain rounded shadow-2xl transition-transform duration-150 ease-out"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transitionProperty: dragging ? 'none' : 'transform',
          }}
        />
      </div>

      {/* Bottom Zoom Controls Bar */}
      <div className="px-4 py-3 bg-[#0f172a] border-t border-white/10 flex flex-wrap items-center justify-center gap-2 shrink-0 pb-safe">
        <button
          type="button"
          onClick={zoomOut}
          disabled={scale <= 1}
          className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white font-bold text-xs inline-flex items-center gap-1.5"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-4 h-4" />
          Zoom Out
        </button>

        <span className="min-w-[58px] text-center font-mono text-xs font-bold text-emerald-400 tabular-nums">
          {Math.round(scale * 100)}%
        </span>

        <button
          type="button"
          onClick={zoomIn}
          disabled={scale >= 5}
          className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white font-bold text-xs inline-flex items-center gap-1.5"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-4 h-4" />
          Zoom In
        </button>

        <button
          type="button"
          onClick={resetView}
          className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs inline-flex items-center gap-1.5"
          aria-label="Reset zoom"
        >
          <RotateCcw className="w-4 h-4" />
          Reset
        </button>

        {onShareWhatsApp && (
          <button
            type="button"
            onClick={onShareWhatsApp}
            className="min-h-[44px] px-5 rounded-full bg-[#10b981] hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            Share to WhatsApp
          </button>
        )}
      </div>
    </div>
  );
};
