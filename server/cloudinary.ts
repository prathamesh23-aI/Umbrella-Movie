import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';

dotenv.config();

const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || 'ii0ylwbp';
const apiKey = process.env.CLOUDINARY_API_KEY || '';
const apiSecret = process.env.CLOUDINARY_API_SECRET || '';

const isConfigured = Boolean(cloudName && apiKey && apiSecret);

if (isConfigured) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  console.log(`✓ Cloudinary initialized for environment: ${cloudName}`);
} else {
  console.log(`ℹ Cloudinary configured in client fetch mode for ${cloudName}. (Provide CLOUDINARY_API_SECRET for server uploads).`);
}

export interface CloudinaryUploadResult {
  url: string;
  secureUrl: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
}

/**
 * Uploads an image (base64 data URI, local path, or remote URL) to Cloudinary.
 */
export async function uploadToCloudinary(
  file: string,
  options: { folder?: string; publicId?: string } = {}
): Promise<CloudinaryUploadResult> {
  if (!isConfigured) {
    throw new Error(
      'Cloudinary API Secret is not configured. Please add CLOUDINARY_API_SECRET to your .env file.'
    );
  }

  const result = await cloudinary.uploader.upload(file, {
    folder: options.folder || 'umbrella-movie/posters',
    public_id: options.publicId,
    resource_type: 'image',
    transformation: [
      { quality: 'auto', fetch_format: 'auto' },
    ],
  });

  return {
    url: result.url,
    secureUrl: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    format: result.format,
  };
}

/**
 * Generates an optimized Cloudinary Fetch CDN URL for any public image.
 */
export function getCloudinaryFetchUrl(
  originalUrl: string,
  options: { width?: number; quality?: string } = {}
): string {
  if (!originalUrl || !originalUrl.startsWith('http')) {
    return originalUrl;
  }
  const widthPart = options.width ? `w_${options.width},` : '';
  const quality = options.quality || 'auto';
  return `https://res.cloudinary.com/${cloudName}/image/fetch/f_auto,q_${quality},${widthPart}${encodeURI(originalUrl)}`;
}

export { cloudinary, isConfigured as isCloudinaryConfigured, cloudName as cloudinaryCloudName };
