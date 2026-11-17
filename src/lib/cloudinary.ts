const CLOUDINARY_CLOUD_NAME =
  import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'ii0ylwbp';

export interface CloudinaryTransformOptions {
  width?: number;
  height?: number;
  crop?: 'fill' | 'scale' | 'fit' | 'thumb';
  quality?: 'auto' | 'auto:eco' | 'auto:good' | 'auto:best' | number;
  format?: 'auto' | 'webp' | 'avif' | 'jpg';
}

/**
 * Transforms an image URL to load through Cloudinary's global Fetch CDN.
 * Automatically optimizes format (WebP/AVIF) and compresses with optimal quality.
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

  // Already a Cloudinary URL
  if (url.includes('res.cloudinary.com')) {
    return url;
  }

  // Only proxy public HTTP/HTTPS images (e.g. TMDB, Wikipedia, poster CDNs)
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url;
  }

  const transforms: string[] = [];

  // Auto format (WebP/AVIF depending on browser support)
  const format = options.format || 'auto';
  const quality = options.quality || 'auto';
  transforms.push(`f_${format}`, `q_${quality}`);

  if (options.width) {
    transforms.push(`w_${options.width}`);
  }
  if (options.height) {
    transforms.push(`h_${options.height}`);
  }
  if (options.crop) {
    transforms.push(`c_${options.crop}`);
  }

  const transformStr = transforms.join(',');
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
