import { isNative } from '../native';

export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

const isCancel = (e: unknown) => /cancel|abort/i.test(String((e as Error)?.name) + String((e as Error)?.message));

/**
 * Hands a text file to the person:
 * - Android / iOS app: writes it to the app's cache and opens the share sheet (Viber, Gmail, Drive, Files…).
 * - Phone browser: the share sheet too, when the browser can share files.
 * - Computer: downloads it.
 */
export async function saveTextFile(name: string, text: string, mime = 'text/csv'): Promise<SaveResult> {
  try {
    if (isNative) {
      const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'), import('@capacitor/share'),
      ]);
      const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: name, files: [uri] });
      return 'shared';
    }
    const file = new File([text], name, { type: mime });
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    }
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'downloaded';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    throw e;
  }
}
