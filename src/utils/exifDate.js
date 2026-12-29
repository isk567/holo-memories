// Lightweight pure-JS JPEG EXIF DateTimeOriginal reader + file.lastModified fallback
// Extracts the actual date a photo was taken without external libraries.

export async function extractPhotoDate(file) {
  try {
    if (file && (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name || ''))) {
      const slice = file.slice(0, 131072); // First 128KB contains EXIF APP1 header
      const buffer = await slice.arrayBuffer();
      const dateStr = parseExifDateFromBuffer(buffer);
      if (dateStr) return formatCaughtDate(dateStr);
    }
  } catch {
    // Fall back to file.lastModified
  }

  if (file?.lastModified) {
    const d = new Date(file.lastModified);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }

  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatCaughtDate(exifAscii) {
  // Format: "YYYY:MM:DD HH:MM:SS"
  const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(exifAscii.trim());
  if (!match) return null;
  const [, yr, mo, dy] = match;
  const dt = new Date(Number(yr), Number(mo) - 1, Number(dy));
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function readAscii(view, offset, length) {
  let out = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function parseExifDateFromBuffer(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return null;

  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset, false);
    offset += 2;
    if (marker === 0xffda || marker === 0xffd9) break;

    const size = view.getUint16(offset, false);
    if (size < 2 || offset + size > view.byteLength) break;

    // APP1 (0xFFE1) + "Exif\0\0"
    if (marker === 0xffe1 && size >= 14 && readAscii(view, offset + 2, 4) === 'Exif') {
      const tiffStart = offset + 8;
      const endianMarker = view.getUint16(tiffStart, false);
      const little = endianMarker === 0x4949;
      if (!little && endianMarker !== 0x4d4d) return null;

      const firstIfdOffset = view.getUint32(tiffStart + 4, little);
      const ifd0 = tiffStart + firstIfdOffset;
      const res0 = scanIfdForDateOrExifPtr(view, tiffStart, ifd0, little);
      if (res0.exifIfdPtr) {
        const resSub = scanIfdForDateOrExifPtr(
          view,
          tiffStart,
          tiffStart + res0.exifIfdPtr,
          little
        );
        if (resSub.date) return resSub.date;
      }
      if (res0.date) return res0.date;
    }
    offset += size;
  }
  return null;
}

function scanIfdForDateOrExifPtr(view, tiffStart, ifdOffset, little) {
  if (ifdOffset + 2 > view.byteLength) return {};
  const entries = view.getUint16(ifdOffset, little);
  let date = null;
  let exifIfdPtr = null;

  for (let i = 0; i < entries; i++) {
    const entryOffset = ifdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, little);
    const count = view.getUint32(entryOffset + 4, little);
    const valOffset = view.getUint32(entryOffset + 8, little);

    // 0x8769 = ExifIFDPointer
    if (tag === 0x8769) {
      exifIfdPtr = valOffset;
    }
    // 0x9003 = DateTimeOriginal, 0x9004 = DateTimeDigitized, 0x0132 = DateTime
    if (tag === 0x9003 || tag === 0x9004 || (!date && tag === 0x0132)) {
      const strPos = tiffStart + valOffset;
      if (count >= 10 && strPos + 10 <= view.byteLength) {
        date = readAscii(view, strPos, Math.min(count, 20));
      }
    }
  }
  return { date, exifIfdPtr };
}
