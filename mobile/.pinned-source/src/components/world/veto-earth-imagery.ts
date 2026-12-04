/**
 * NASA / GSFC Earth imagery. Served through same-origin, allowlisted Vercel
 * rewrites to avoid cross-origin canvas taint and key-based map dependencies.
 * Satellite textures are historical composites, never live satellite feeds.
 * Source credits: https://svs.gsfc.nasa.gov/2915 and /2916
 */
export type EarthImagePixels = {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
};
export type EarthImagery = {
  blueMarble: EarthImagePixels | null;
  cityLights: EarthImagePixels | null;
};

const NASA_TEXTURES = {
  blueMarble: "/earth/blue-marble.png",
  cityLights: "/earth/city-lights.png",
} as const;

let cached: Promise<EarthImagery> | null = null;

function loadImagePixels(url: string): Promise<EarthImagePixels | null> {
  return new Promise(resolve => {
    const image = new Image();
    let settled = false;
    const finish = (result: EarthImagePixels | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      resolve(result);
    };
    const timeout = window.setTimeout(() => finish(null), 15000);
    image.decoding = "async";
    image.onload = () => {
      try {
        if (image.naturalWidth < 900 || image.naturalHeight < 450) {
          finish(null);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return finish(null);
        ctx.drawImage(image, 0, 0);
        finish({
          pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        // If the proxy or canvas reading fails, the offline geographic
        // fallback still shows a complete and interactive Earth.
        finish(null);
      }
    };
    image.onerror = () => finish(null);
    image.src = url;
  });
}

/** Load once, in parallel, when the component mounts in the browser. */
export function loadEarthImagery(): Promise<EarthImagery> {
  if (!cached) {
    cached = Promise.all([
      loadImagePixels(NASA_TEXTURES.blueMarble),
      loadImagePixels(NASA_TEXTURES.cityLights),
    ]).then(([blueMarble, cityLights]) => ({blueMarble, cityLights}));
  }
  return cached;
}

/** Longitude of subsolar point, latitude of approximate solar declination.
 * Used for a smoothly evolving visual day-night terminator, not weather.
 */
export function earthSolarVector(now: Date): {longitude: number; latitude: number} {
  const utc = now.getUTCHours() + now.getUTCMinutes()/60 + now.getUTCSeconds()/3600;
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const day = (now.getTime() - start) / 86400000;
  return {
    longitude: (12-utc)*15,
    latitude: 23.44 * Math.sin(2*Math.PI*(day-80)/365.2422),
  };
}
