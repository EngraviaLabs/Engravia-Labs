import { Response } from 'express';

export function toPublicImageUrl(url: string | undefined, endpointPath: string, version?: string | number): string {
  if (!url) return '';
  if (!url.startsWith('data:')) return url;
  return version ? `${endpointPath}?v=${version}` : endpointPath;
}

export function sendDataUriImage(res: Response, imageUrl?: string) {
  if (!imageUrl) {
    return res.status(404).json({ success: false, message: 'Image not found.' });
  }

  if (!imageUrl.startsWith('data:')) {
    return res.redirect(302, imageUrl);
  }

  const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return res.status(404).json({ success: false, message: 'Invalid image data.' });
  }

  const mimeType = match[1];
  const buffer = Buffer.from(match[2], 'base64');

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Length', String(buffer.length));
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  return res.send(buffer);
}
