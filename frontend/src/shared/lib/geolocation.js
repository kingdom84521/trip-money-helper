const TIMEOUT_MS = 15_000;
const MAX_AGE_MS = 30_000;

export const canLocate = 'geolocation' in navigator;

/** 問一次現在的位置，用最高的精確度。不允許或問不到就回傳 null。位置只留在這支手機，不會存起來。 */
export function locateOnce() {
  if (!canLocate) return Promise.resolve(null);
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ position: { lat: coords.latitude, lng: coords.longitude }, accuracy: coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: TIMEOUT_MS, maximumAge: MAX_AGE_MS }
    );
  });
}
