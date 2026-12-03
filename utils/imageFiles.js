// Which image files the site accepts. Mirrors the backend's rule
// (src/Global/uploads/image-upload.ts in Tahams-backend): a JPG, PNG, WebP or
// GIF, judged by type first and then by name, so "IMG_1.PNG", "photo.jfif" or
// a file the browser didn't label are all fine. The backend checks the real
// bytes again and has the final say; this is only for instant feedback.

export const IMAGE_HELP = 'Use a JPG, PNG, WebP or GIF image.';

// For <input type="file" accept>. Extensions are listed too, because some
// systems don't map every JPEG name (.jfif, .pjp) to image/jpeg.
export const IMAGE_ACCEPT =
  'image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.jpe,.jfif,.pjpeg,.pjp,.webp,.gif';

const IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/gif',
];
const IMAGE_NAME = /\.(jpe?g|jpe|jfif|pjpeg|pjp|png|webp|gif)$/i;

const isHeic = (file) =>
  /^image\/hei[cf]/i.test(file?.type || '') || /\.hei[cf]$/i.test(file?.name || '');

export const isSupportedImage = (file) =>
  !!file &&
  !isHeic(file) &&
  (IMAGE_TYPES.includes(String(file.type || '').toLowerCase()) ||
    IMAGE_NAME.test(file.name || ''));

// '' when the file is fine, otherwise a message a person can act on.
export const imageFileProblem = (file, maxMb) => {
  if (!file) return '';
  if (isHeic(file)) {
    return 'iPhone HEIC photos are not supported. Export the photo as JPG (or set Camera > Formats to "Most Compatible") and upload it again.';
  }
  if (!isSupportedImage(file)) {
    return `"${file.name || 'This file'}" is not a supported image. ${IMAGE_HELP}`;
  }
  if (maxMb && file.size > maxMb * 1024 * 1024) {
    return `"${file.name}" is too large. The limit is ${maxMb} MB.`;
  }
  return '';
};
