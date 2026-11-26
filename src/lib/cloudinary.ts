const CLOUDINARY_CLOUD_NAME =
  import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'ii0ylwbp';

export interface CloudinaryTransformOptions {
  width?: number;
  height?: number;
  crop?: 'fill' | 'scale' | 'fit' | 'thumb' | 'limit';
  quality?: 'auto' | 'auto:eco' | 'auto:good' | 'auto:best' | 'auto:low' | number;
  format?: 'auto' | 'webp' | 'avif' | 'jpg';
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Returns true when the browser signals data-saver mode or a slow cellular link.
 */
export function isSlowConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g';
}

function buildTransformString(options: CloudinaryTransformOptions): string {
  const slow = isSlowConnection();
  const format = options.format || 'auto';
  const quality = options.quality || (slow ? 'auto:eco' : 'auto');
  const transforms: string[] = [`f_${format}`, `q_${quality}`, 'dpr_auto'];

  if (options.width) {
    const targetWidth = slow
      ? Math.min(options.width, options.width > 600 ? 720 : 280)
      : options.width;
    transforms.push(`w_${targetWidth}`);
    if (!options.crop) {
      transforms.push('c_limit');
    }
  }
  if (options.height) {
    transforms.push(`h_${options.height}`);
  }
  if (options.crop) {
    transforms.push(`c_${options.crop}`);
  }

  return transforms.join(',');
}

/**
 * Transforms an image URL to load through Cloudinary's global Fetch/Upload CDN.
 * Automatically optimizes format (WebP/AVIF), adapts quality for slow connections,
 * and caps width so cards never download full-resolution source images.
 */
export function getOptimizedImageUrl(
  url?: string | null,
  options: CloudinaryTransformOptions = {}
): string {
  if (!url || typeof url !== 'string') return '';

  // Local assets or relative paths don't need Cloudinary fetch
  if (url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  // Inject optimization transforms into bare Cloudinary upload URLs (e.g. /image/upload/v123/...)
  if (url.includes('res.cloudinary.com')) {
    const uploadMarker = '/image/upload/';
    const idx = url.indexOf(uploadMarker);
    if (idx !== -1) {
      const rest = url.slice(idx + uploadMarker.length);
      const firstSeg = rest.split('/')[0] || '';
      const hasTransforms = firstSeg.includes(',') || /^(?:f_|q_|w_|h_|c_|dpr_)/.test(firstSeg);
      if (!hasTransforms) {
        const transformStr = buildTransformString(options);
        return `${url.slice(0, idx + uploadMarker.length)}${transformStr}/${rest}`;
      }
    }
    return url;
  }

  // Only proxy public HTTP/HTTPS images (e.g. TMDB, Wikipedia, poster CDNs)
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url;
  }

  const transformStr = buildTransformString(options);
  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/fetch/${transformStr}/${encodeURI(url)}`;
}

/**
 * Upload an image (base64 or remote URL) to the Umbrella Movie Cloudinary account.
 */
export async function uploadImageToCloudinary(
  image: string,
  folder = 'umbrella-movie/posters'
): Promise<{ secureUrl: string; publicId: string; width: number; height: number }> {
  const response = await fetch('/api/upload/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image, folder }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to upload image to Cloudinary.');
  }

  return data;
}
