import { useEffect, useState } from 'react';

/**
 * Custom wallpaper ("your photo"). The image is resized in the browser and stored on THIS device only
 * (localStorage) — it is never uploaded to the server or shared with other citizens.
 */
const KEY = 'jotos.wallpaper.custom';
const EVENT = 'jotos-wallpaper';
const MAX_SIDE = 1600;

export function getCustomWallpaper(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export function clearCustomWallpaper() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')); };
    img.src = url;
  });
}

export async function setCustomWallpaperFromFile(file: File): Promise<{ ok: boolean; error?: string }> {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'Please choose an image file (JPG, PNG, WebP or HEIC).' };
  if (file.size > 40 * 1024 * 1024) return { ok: false, error: 'That image is too large (over 40 MB).' };
  try {
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
    let quality = 0.85;
    let data = canvas.toDataURL('image/jpeg', quality);
    while (data.length > 1_800_000 && quality > 0.45) { quality -= 0.1; data = canvas.toDataURL('image/jpeg', quality); }
    try { localStorage.setItem(KEY, data); } catch { return { ok: false, error: 'This browser has no room to save the photo. Try a smaller image.' }; }
    window.dispatchEvent(new Event(EVENT));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export function useCustomWallpaper(): string | null {
  const [url, setUrl] = useState(getCustomWallpaper);
  useEffect(() => {
    const on = () => setUrl(getCustomWallpaper());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  return url;
}
