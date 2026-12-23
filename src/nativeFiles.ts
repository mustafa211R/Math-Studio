import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

/** Android WebView ignores <a download>, so exports are written to Download/MathStudio instead. */
async function save(data: Promise<Blob>, name: string) {
  try {
    const blob = await data;
    const base64 = await new Promise<string>((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1] ?? '');
      r.onerror = () => fail(r.error);
      r.readAsDataURL(blob);
    });
    // Needed on Android 10 and older; newer versions may reject the request, so ignore that.
    await Filesystem.requestPermissions().catch(() => undefined);
    const safe = name.replace(/[\\/:*?"<>|]/g, '_');
    const dot = safe.lastIndexOf('.');
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
    const file = dot > 0 ? `${safe.slice(0, dot)}-${stamp}${safe.slice(dot)}` : `${safe}-${stamp}`;
    await Filesystem.writeFile({ path: `Download/MathStudio/${file}`, data: base64, directory: Directory.ExternalStorage, recursive: true });
    alert(`تم الحفظ / Saved: Download/MathStudio/${file}`);
  } catch (e) {
    alert(`تعذر الحفظ / Save failed: ${e instanceof Error ? e.message : e}`);
  }
}

export function installNativeDownloads() {
  if (!Capacitor.isNativePlatform()) return;
  // fetch() starts at once, before the caller revokes the blob URL.
  const handle = (a: HTMLAnchorElement) => void save(fetch(a.href).then(r => r.blob()), a.download || 'file');
  const patch = (win: Window & typeof globalThis) => {
    const proto = win.HTMLAnchorElement.prototype;
    const click = proto.click;
    proto.click = function () { if (this.hasAttribute('download')) handle(this); else click.call(this); };
    win.document.addEventListener('click', e => {
      const a = (e.target as Element).closest?.('a[download]');
      if (a) { e.preventDefault(); handle(a as HTMLAnchorElement); }
    }, true);
  };
  patch(window);
  // The Image Lab runs in a same-origin iframe and calls this hook.
  (window as any).__patchDownloads = patch;
}
