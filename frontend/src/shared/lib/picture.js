import { ApiError, ErrorKind } from '../api/index.js';

const MAX_SIDE = 1280;
const QUALITY = 0.8;

/** 把照片縮小成 JPEG，手機才存得下。透明的地方變成白色。 */
export async function shrinkPicture(file) {
  let picture;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new ApiError(ErrorKind.REJECTED, '這張圖片打不開，請換一張。');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(picture.width * scale)),
    height: Math.max(1, Math.round(picture.height * scale))
  });
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
}
