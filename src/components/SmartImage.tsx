import { useState, useEffect } from 'react';
import { Film } from 'lucide-react';
import { getOptimizedImageUrl } from '../lib/cloudinary';

interface SmartImageProps {
  src: string;
  alt: string;
  fallbackTitle?: string;
  className?: string;
  width?: number;
  height?: number;
  optimize?: boolean;
  priority?: boolean;
}

export function SmartImage({
  src,
  alt,
  fallbackTitle,
  className = '',
  width,
  height,
  optimize = true,
  priority = false,
}: SmartImageProps) {
  // Default to a card-sized width so callers without an explicit width don't fetch full-res originals
  const effectiveWidth = width ?? 360;
  const initialSrc = optimize && src ? getOptimizedImageUrl(src, { width: effectiveWidth, height }) : src;
  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const nextSrc = optimize && src ? getOptimizedImageUrl(src, { width: effectiveWidth, height }) : src;
    setCurrentSrc(nextSrc);
    setFailed(false);
  }, [src, optimize, effectiveWidth, height]);

  const handleError = () => {
    // If the Cloudinary optimized fetch URL fails, gracefully fall back to the original source URL
    if (currentSrc !== src && src) {
      setCurrentSrc(src);
    } else {
      setFailed(true);
    }
  };

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#111827] via-[#0E152B] to-[#1A2038] text-slate-300 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Film className="w-8 h-8 text-[#FFC400]/75 mb-2" />
        {fallbackTitle && (
          <span className="font-display text-sm font-semibold text-white/90 line-clamp-2">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onError={handleError}
      className={className}
    />
  );
}
