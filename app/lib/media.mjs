import { requireThat } from './errors.mjs';
export const MEDIA_LIMIT = 25 * 1024 * 1024;
/** Header validation only. Actual display decoding belongs to the browser, not a claimed hardened native decoder. */
export function inspectImage(bytes) {
    requireThat(Buffer.isBuffer(bytes) && bytes.length > 12 && bytes.length <= MEDIA_LIMIT, 'IMAGE_LIMIT', 'Image must be a JPEG, PNG or WebP file no larger than 25 MiB.');
    let width, height, extension, mime;
    if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
        requireThat(bytes.length >= 33 && bytes.toString('ascii', 12, 16) === 'IHDR', 'IMAGE_HEADER', 'Invalid PNG header.');
        width = bytes.readUInt32BE(16);
        height = bytes.readUInt32BE(20);
        extension = 'png';
        mime = 'image/png';
    }
    else if (bytes[0] === 255 && bytes[1] === 216) {
        extension = 'jpg';
        mime = 'image/jpeg';
        let p = 2;
        while (p + 4 < bytes.length) {
            if (bytes[p++] !== 255)
                break;
            while (bytes[p] === 255)
                p++;
            const marker = bytes[p++];
            if (marker === 217 || marker === 218)
                break;
            const len = bytes.readUInt16BE(p);
            requireThat(len >= 2 && p + len <= bytes.length, 'IMAGE_HEADER', 'Invalid JPEG segment.');
            if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
                requireThat(len >= 8, 'IMAGE_HEADER', 'Invalid JPEG size.');
                height = bytes.readUInt16BE(p + 3);
                width = bytes.readUInt16BE(p + 5);
                break;
            }
            p += len;
        }
    }
    else if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
        extension = 'webp';
        mime = 'image/webp';
        const type = bytes.toString('ascii', 12, 16);
        if (type === 'VP8X' && bytes.length >= 30) {
            requireThat(!(bytes[20] & 2), 'IMAGE_ANIMATION', 'Animated images are unsupported.');
            width = 1 + bytes.readUIntLE(24, 3);
            height = 1 + bytes.readUIntLE(27, 3);
        }
        else if (type === 'VP8 ' && bytes.length >= 30) {
            requireThat(bytes[23] === 157 && bytes[24] === 1 && bytes[25] === 42, 'IMAGE_HEADER', 'Invalid WebP signature.');
            width = bytes.readUInt16LE(26) & 16383;
            height = bytes.readUInt16LE(28) & 16383;
        }
        else if (type === 'VP8L' && bytes.length >= 25) {
            requireThat(bytes[20] === 47, 'IMAGE_HEADER', 'Invalid lossless WebP signature.');
            const bits = bytes.readUInt32LE(21);
            width = (bits & 16383) + 1;
            height = ((bits >>> 14) & 16383) + 1;
        }
    }
    requireThat(width > 0 && height > 0 && width * height <= 40000000 && width <= 30000 && height <= 30000, 'IMAGE_FORMAT', 'Unsupported, unreadable or oversized image dimensions.');
    return { width, height, extension, mime, bytes: bytes.length };
}
