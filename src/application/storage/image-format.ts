import { crc32 } from 'node:zlib';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const jpegFrameMarkers = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

export function isPng(bytes: Buffer): boolean {
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(pngSignature))
    return false;
  if (
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('latin1', 12, 16) !== 'IHDR' ||
    bytes.readUInt32BE(16) === 0 ||
    bytes.readUInt32BE(20) === 0
  )
    return false;

  let hasImageData = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const end = offset + 8 + size;
    if (
      end + 4 > bytes.length ||
      crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end)
    )
      return false;
    if (type === 'IDAT' && size > 0) hasImageData = true;
    if (type === 'IEND')
      return hasImageData && size === 0 && end + 4 === bytes.length;
    offset = end + 4;
  }
  return false;
}

export function isJpeg(bytes: Buffer): boolean {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let hasFrame = false;
  let hasScanData = false;
  let inScan = false;
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) {
      if (!inScan) return false;
      hasScanData = true;
      continue;
    }
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9)
      return hasFrame && hasScanData && offset === bytes.length;
    if (inScan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) {
      if (marker === 0) hasScanData = true;
      continue;
    }
    if (
      marker < 0xc0 ||
      marker === 0xd8 ||
      (marker >= 0xd0 && marker <= 0xd7) ||
      offset + 2 > bytes.length
    )
      return false;
    const size = bytes.readUInt16BE(offset);
    if (size < 2 || offset + size > bytes.length) return false;
    if (jpegFrameMarkers.has(marker)) {
      if (
        size < 11 ||
        bytes.readUInt16BE(offset + 3) === 0 ||
        bytes.readUInt16BE(offset + 5) === 0 ||
        size !== 8 + 3 * bytes[offset + 7]
      )
        return false;
      hasFrame = true;
    }
    inScan = marker === 0xda;
    if (inScan && (!hasFrame || size < 8 || size !== 6 + 2 * bytes[offset + 2]))
      return false;
    offset += size;
  }
  return false;
}

function hasWebpFrame(
  bytes: Buffer,
  start: number,
  end: number,
  allowAnimation: boolean,
): boolean {
  let hasFrame = false;
  let offset = start;
  while (offset + 8 <= end) {
    const type = bytes.toString('latin1', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const data = offset + 8;
    const dataEnd = data + size;
    offset = dataEnd + (size % 2);
    if (offset > end) return false;
    if (type === 'VP8 ') {
      if (
        size <= 10 ||
        bytes[data] % 2 !== 0 ||
        bytes[data + 3] !== 0x9d ||
        bytes[data + 4] !== 1 ||
        bytes[data + 5] !== 0x2a
      )
        return false;
      hasFrame = true;
    }
    if (type === 'VP8L') {
      if (size <= 5 || bytes[data] !== 0x2f || bytes[data + 4] >> 5 !== 0)
        return false;
      hasFrame = true;
    }
    if (type === 'ANMF' && allowAnimation) {
      if (size <= 16 || !hasWebpFrame(bytes, data + 16, dataEnd, false))
        return false;
      hasFrame = true;
    }
  }
  return offset === end && hasFrame;
}

export function isWebp(bytes: Buffer): boolean {
  return (
    bytes.length >= 20 &&
    bytes.toString('latin1', 0, 4) === 'RIFF' &&
    bytes.readUInt32LE(4) === bytes.length - 8 &&
    bytes.toString('latin1', 8, 12) === 'WEBP' &&
    hasWebpFrame(bytes, 12, bytes.length, true)
  );
}
