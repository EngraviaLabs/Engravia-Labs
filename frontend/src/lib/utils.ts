export function getImageUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('data:')) return url;

  if (url.startsWith('http://') || url.startsWith('https://')) {
    if (url.startsWith('http://localhost') || url.startsWith('https://localhost') || url.startsWith('http://127.0.0.1')) {
      const cleanPath = url.replace(/^https?:\/\/[^\/]+/, '');
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
      const backendBase = apiUrl.replace(/\/api\/?$/, '');
      return `${backendBase}${cleanPath}`;
    }
    if (url.includes('res.cloudinary.com') && url.includes('/upload/') && !url.includes('f_auto')) {
      return url.replace('/upload/', '/upload/f_auto,q_auto/');
    }
    return url;
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  const backendBase = apiUrl.replace(/\/api\/?$/, '');

  let cleanPath = url;
  if (!cleanPath.startsWith('/')) {
    cleanPath = '/' + cleanPath;
  }

  return `${backendBase}${cleanPath}`;
}

export function isInlineImage(url?: string): boolean {
  return Boolean(url && url.startsWith('data:'));
}

const KNOWN_COLOR_HEX: Record<string, string> = {
  gold: '#D4AF37',
  'gold engraving': '#D4AF37',
  'metallic gold': '#D4AF37',
  silver: '#C0C0C0',
  'silver engraving': '#C0C0C0',
  'rose gold': '#E0BFB8',
  'rose gold engraving': '#E0BFB8',
  white: '#F5F5F5',
  'white engraving': '#F5F5F5',
  black: '#1A1A1A',
  'black engraving': '#1A1A1A',
  copper: '#B87333',
  bronze: '#CD7F32',
  brass: '#B5A642',
  'antique brass': '#A68938',
  red: '#C0392B',
  maroon: '#800000',
  blue: '#2980B9',
  'royal blue': '#2454A6',
  green: '#27AE60',
  emerald: '#1E8449',
  ivory: '#FFFFF0',
  cream: '#FFFDD0',
  grey: '#808080',
  gray: '#808080',
};

export function parseColorOption(option: string): { label: string; hex: string } {
  const trimmed = (option || '').trim();
  if (trimmed.includes('|')) {
    const [name, hex] = trimmed.split('|');
    const cleanName = name.trim();
    const cleanHex = hex?.trim();
    if (cleanHex && /^#[0-9A-Fa-f]{3,8}$/.test(cleanHex)) {
      return { label: cleanName, hex: cleanHex };
    }
    return { label: cleanName, hex: KNOWN_COLOR_HEX[cleanName.toLowerCase()] || '#D4AF37' };
  }
  if (/^#[0-9A-Fa-f]{3,8}$/.test(trimmed)) {
    return { label: trimmed, hex: trimmed };
  }
  return { label: trimmed, hex: KNOWN_COLOR_HEX[trimmed.toLowerCase()] || '#D4AF37' };
}
