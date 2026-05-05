import { BadRequestException } from '@nestjs/common';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_SIZE_LABEL = '5 MB';

export function assertAvatarImageSize(avatarUrl?: string | null) {
  if (!avatarUrl) {
    return;
  }

  const size = imageByteLength(avatarUrl);

  if (size > MAX_IMAGE_SIZE_BYTES) {
    throw new BadRequestException(`ছবির সাইজ সর্বোচ্চ ${MAX_IMAGE_SIZE_LABEL} হতে পারবে`);
  }
}

function imageByteLength(value: string) {
  const dataUrl = /^data:([^;,]+);base64,([\s\S]*)$/i.exec(value);

  if (!dataUrl) {
    return Buffer.byteLength(value, 'utf8');
  }

  if (!dataUrl[1].toLowerCase().startsWith('image/')) {
    throw new BadRequestException('শুধু ছবি আপলোড করা যাবে');
  }

  return base64ByteLength(dataUrl[2]);
}

function base64ByteLength(value: string) {
  const normalized = value.replace(/\s/g, '');

  if (!normalized) {
    return 0;
  }

  const padding = normalized.endsWith('==') ? 2 : normalized.endsWith('=') ? 1 : 0;
  return Math.floor((normalized.length * 3) / 4) - padding;
}
