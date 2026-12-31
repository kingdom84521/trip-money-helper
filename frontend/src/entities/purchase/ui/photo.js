import { api } from '../../../shared/api/index.js';
import { h } from '../../../shared/lib/index.js';
import { note } from '../../../shared/ui/index.js';

const urls = new Map(); // 這次打開 app 已經讀過的圖片

async function urlOf(photo) {
  if (!urls.has(photo.id)) {
    const blob = await api.photos.read(photo);
    if (blob && !urls.has(photo.id)) urls.set(photo.id, URL.createObjectURL(blob));
  }
  return urls.get(photo.id);
}

/** look 是 thumb、shot 或 whole。whole 讀不到的時候會說明。 */
export function photoImage(photo, look, alt = '') {
  const image = h('img', { class: look, alt, src: urls.get(photo.id) });
  if (urls.has(photo.id)) return image;
  urlOf(photo).then(url => {
    if (url) image.src = url;
    else if (alt) image.replaceWith(note('這支手機還沒有這張圖片。連接 Google 之後就看得到。'));
  });
  return image;
}

export const thumbnail = wish => wish.photos?.length > 0 && photoImage(wish.photos[0], 'thumb');

/** 一排可以點開的圖片。 */
export const photoStrip = (photos, { look = 'shot', onOpen }) =>
  photos.map((photo, index) =>
    h(
      'button',
      { type: 'button', 'aria-label': `看第 ${index + 1} 張圖片`, onclick: () => onOpen(photo) },
      photoImage(photo, look)
    )
  );
