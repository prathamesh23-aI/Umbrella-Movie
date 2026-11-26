import { useState } from 'react';

const LOGO_MASCOT_SRC = '/assets/aistudio/Umbrella_Movie_Popcorn_Mascot_icon.png';

interface BrandLogoProps {
  onClick?: () => void;
  variant?: 'dark' | 'light';
}

export function BrandLogo({ onClick, variant = 'dark' }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC400] rounded-lg px-1 py-0.5 cursor-pointer"
      aria-label="Umbrella Movie Home"
    >
      <span className="relative w-12 h-8 rounded-lg overflow-hidden border border-[#FFC400]/45 bg-[#060916] shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
        {!imgFailed ? (
          <img
            src={LOGO_MASCOT_SRC}
            alt="Umbrella Movie Popcorn Mascot Logo"
            width={48}
            height={32}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-[50%_28%] scale-125"
          />
        ) : (
          <svg
            width="24"
            height="24"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M7 18.5C7 12.1487 11.9249 7 18 7C24.0751 7 29 12.1487 29 18.5C27.2 17.3 25.1 17.3 23.5 18.5C21.8 17.3 19.9 17.3 18 18.5C16.1 17.3 14.2 17.3 12.5 18.5C10.9 17.3 8.8 17.3 7 18.5Z"
              fill="#FFC400"
            />
            <path
              d="M18 18.5V26.2C18 27.7464 19.2536 29 20.8 29C22.3464 29 23.6 27.7464 23.6 26.2"
              stroke="#FFC400"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
      <span
        className={`inline-flex items-center gap-1.5 font-display text-lg sm:text-xl font-bold tracking-tight ${
          variant === 'light' ? 'text-[#080B18]' : 'text-[#FFF8E7]'
        }`}
      >
        <span>Umbrella</span>
        <span className="px-1.5 py-0.5 rounded-md bg-[#FFC400] text-[#080B18] text-[10px] font-extrabold tracking-widest uppercase leading-none">
          MOVIE
        </span>
      </span>
    </button>
  );
}
