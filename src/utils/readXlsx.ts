/** Minimal reader for the first sheet of an .xlsx file (zip + XML), no dependencies. */
export async function readXlsx(file: File): Promise<unknown[][]> {
  const buf = await file.arrayBuffer(), v = new DataView(buf), dec = new TextDecoder();
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Not a valid .xlsx file.');
  const entries: Record<string, { method: number; size: number; at: number }> = {};
  for (let p = v.getUint32(end + 16, true), i = 0; i < v.getUint16(end + 10, true); i++) {
    const len = v.getUint16(p + 28, true);
    entries[dec.decode(new Uint8Array(buf, p + 46, len))] = { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
    p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const xml = async (name: string) => {
    const e = entries[name];
    if (!e) return null;
    const start = e.at + 30 + v.getUint16(e.at + 26, true) + v.getUint16(e.at + 28, true);
    let blob = new Blob([new Uint8Array(buf, start, e.size)]);
    if (e.method === 8) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    return new DOMParser().parseFromString(await blob.text(), 'application/xml');
  };
  const tags = (node: Document | Element, t: string) => Array.from(node.getElementsByTagName(t));
  const shared = await xml('xl/sharedStrings.xml');
  const strings = shared ? tags(shared, 'si').map((s) => tags(s, 't').map((t) => t.textContent).join('')) : [];
  const first = Object.keys(entries).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0];
  const sheet = first ? await xml(first) : null;
  if (!sheet) throw new Error('No worksheet found.');
  return tags(sheet, 'row').map((row) => {
    const out: unknown[] = [];
    tags(row, 'c').forEach((c) => {
      const col = [...(c.getAttribute('r') ?? 'A').replace(/\d/g, '')].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const raw = tags(c, 'v')[0]?.textContent ?? tags(c, 't')[0]?.textContent ?? '';
      out[col] = c.getAttribute('t') === 's' ? strings[Number(raw)] : raw;
    });
    return Array.from(out);
  });
}
