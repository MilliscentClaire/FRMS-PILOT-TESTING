import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { parseFacilityImages } from "../lib/facilityImageUtils";

interface FacilityImageGalleryProps {
  imageUrl?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
}

/**
 * Drop-in replacement for a single facility <img>.
 * Keeps the exact same container dimensions and layout; when a facility has
 * multiple images, overlays subtle prev/next arrows and a "1 / N" pill.
 */
export function FacilityImageGallery({
  imageUrl,
  alt,
  className = "",
  imgClassName = "w-full h-full object-cover",
}: FacilityImageGalleryProps) {
  const images = parseFacilityImages(imageUrl);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [imageUrl]);

  if (images.length === 0) return null;

  const safeIdx = index < images.length ? index : 0;
  const hasMultiple = images.length > 1;

  const goPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const goNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIndex((prev) => (prev + 1) % images.length);
  };

  return (
    <div className={`relative group ${className}`}>
      <img
        src={images[safeIdx]}
        alt={`${alt}${hasMultiple ? ` (${safeIdx + 1} of ${images.length})` : ""}`}
        className={imgClassName}
      />
      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous facility image"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-opacity cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next facility image"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-opacity cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-medium">
            {safeIdx + 1} / {images.length}
          </span>
        </>
      )}
    </div>
  );
}
