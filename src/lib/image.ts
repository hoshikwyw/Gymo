import { AppError } from '../data/api';

/**
 * Shrinks a photo before it is saved or uploaded: longest side at most `maxSide` px, JPEG.
 * A phone photo of several MB becomes about 60–150 KB, which matters on Myanmar mobile data.
 */
export async function compressImage(file: File, maxSide = 900, quality = 0.72): Promise<string> {
  if (!file.type.startsWith('image/')) throw new AppError('errors.photo');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new AppError('errors.photo');
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}

/** A profile photo: the middle square of the picture, `side` px, JPEG (about 20–40 KB). */
export async function squareImage(file: File, side = 480, quality = 0.8): Promise<string> {
  if (!file.type.startsWith('image/')) throw new AppError('errors.photo');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new AppError('errors.photo');
  }
  const crop = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(side, crop);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, out, out);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}
