const SCAN_EVERY_MS = 200;
const SCAN_SIDE = 640;

export const canFilm = Boolean(navigator.mediaDevices?.getUserMedia);

/** 手機瀏覽器自己會認 QR code 的就用它的，不會的（iPhone）才載入 jsqr。畫面只在手機上看，不會存也不會傳出去。 */
async function createReader() {
  if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    return async video => (await detector.detect(video))[0]?.rawValue;
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  return async video => {
    const scale = Math.min(1, SCAN_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    Object.assign(canvas, { width, height });
    pen.drawImage(video, 0, 0, width, height);
    return jsQR(pen.getImageData(0, 0, width, height).data, width, height)?.data;
  };
}

/** 相機。每看到一個新的 QR code 就呼叫 onFound。 */
export class Camera {
  #stream = null;
  #onFound;

  constructor(onFound) {
    this.#onFound = onFound;
    this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
    this.video.setAttribute('aria-label', '相機畫面');
  }

  get isOpen() {
    return Boolean(this.#stream);
  }

  async open() {
    this.#stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    this.video.srcObject = this.#stream;
    this.resume();
    this.#scan();
  }

  /** 重畫會讓影片停住，要再播一次。 */
  resume() {
    this.video.play().catch(() => {});
  }

  close() {
    this.#stream?.getTracks().forEach(track => track.stop());
    this.#stream = null;
  }

  async #scan() {
    const read = await createReader().catch(() => null); // 讀不到程式的話，還是可以貼網址
    let last = '';
    while (read && this.isOpen) {
      const text = this.video.videoWidth ? await read(this.video).catch(() => '') : '';
      if (this.isOpen && text && text !== last) {
        last = text;
        await this.#onFound(text);
      }
      await new Promise(resolve => setTimeout(resolve, SCAN_EVERY_MS));
    }
  }
}
