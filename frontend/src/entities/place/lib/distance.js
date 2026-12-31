const METERS_PER_KM = 1000;

export const distanceText = meters =>
  meters < METERS_PER_KM ? `${Math.round(meters)} 公尺` : `${(meters / METERS_PER_KM).toFixed(1)} 公里`;
