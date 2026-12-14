// Test drivers only. WebView2 can hold the marker exclusively after creating it.
// Take one sample; the caller owns the startup deadline and verifies the live browser identity.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function readProfileMarkers(profile, read = readFileSync) {
  const records = [];
  for (const folder of [join(profile, 'EBWebView'), profile]) {
    let contents;
    try {
      contents = read(join(folder, 'DevToolsActivePort'), 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'EBUSY') continue;
      throw error;
    }
    const lines = contents.trimEnd().split(/\r?\n/);
    if (lines.length !== 2) continue;
    const [portText, pathname] = lines;
    if (!/^\d{1,5}$/.test(portText) || !/^\/devtools\/browser\/[a-zA-Z0-9-]+$/.test(pathname)) continue;
    const port = Number(portText);
    if (port > 0 && port <= 65535) records.push({ port, pathname });
  }
  return records;
}
