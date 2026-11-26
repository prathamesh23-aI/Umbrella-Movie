import { useState } from 'react';
import { motion } from 'motion/react';
import { Popcorn } from 'lucide-react';

export type MascotVariant =
  | 'idle'
  | 'bounce'
  | 'celebrate'
  | 'ticket'
  | 'confused'
  | 'offline';

interface PopcornMascotProps {
  size?: 'sm' | 'md' | 'lg';
  caption?: string;
  variant?: MascotVariant;
  badgeText?: string;
}

const MASCOT_SRC = '/assets/aistudio/Umbrella_Movie_Popcorn_Mascot_card.jpg';

export function PopcornMascot({
  size = 'md',
  caption,
  variant = 'idle',
  badgeText,
}: PopcornMascotProps) {
  const [errored, setErrored] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-28 aspect-video rounded-xl'
      : size === 'lg'
        ? 'w-72 sm:w-80 aspect-video rounded-2xl'
        : 'w-48 sm:w-56 aspect-video rounded-2xl';

  const animationProps =
    variant === 'bounce'
      ? {
          animate: { y: [0, -8, 0] },
          transition: { duration: 3, repeat: Infinity, ease: 'easeInOut' as const },
        }
      : variant === 'celebrate'
        ? {
            initial: { opacity: 0, scale: 0.94 },
            animate: { opacity: 1, scale: 1, y: [0, -5, 0] },
            transition: {
              opacity: { duration: 0.5 },
              scale: { duration: 0.5 },
              y: { duration: 5, repeat: Infinity, ease: 'easeInOut' as const },
            },
          }
        : variant === 'confused'
          ? {
              animate: { rotate: [-1.5, 1.5, -1.5] },
              transition: { duration: 3, repeat: Infinity, ease: 'easeInOut' as const },
            }
          : variant === 'ticket'
            ? {
                animate: { y: [0, -4, 0] },
                transition: { duration: 3.5, repeat: Infinity, ease: 'easeInOut' as const },
              }
            : {
                whileHover: { scale: 1.03 },
                transition: { duration: 0.3 },
              };

  return (
    <div className="inline-flex flex-col items-center gap-3">
      <motion.div
        {...animationProps}
        className={`relative ${dims} overflow-hidden border border-[#FFC400]/25 bg-[#060916] shadow-[0_12px_40px_rgba(255,196,0,0.08)] shrink-0 flex items-center justify-center`}
      >
        {!errored ? (
          <img
            src={MASCOT_SRC}
            alt="Popcorn — Umbrella Movie 3D mascot wearing sunglasses under yellow umbrella"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setErrored(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <Popcorn className="w-8 h-8 text-[#FFC400]" />
        )}

        {badgeText && (
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-[#080B18]/85 border border-[#FFC400]/40 text-[10px] font-semibold text-[#FFDA63]">
            {badgeText}
          </span>
        )}
      </motion.div>
      {caption && (
        <p className="text-xs sm:text-sm text-[#FFF8E7]/75 text-center max-w-sm leading-relaxed">
          {caption}
        </p>
      )}
    </div>
  );
}
