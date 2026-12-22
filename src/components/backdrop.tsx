"use client";

import { useEffect, useRef, useState } from "react";
import { nameCardUrl } from "./player-plate";

const WIDTH = 96;
const RADIUS = 2;
const DARKEST = 80;
const BRIGHTEST = 140;

/** Averages each pixel with its neighbours along one axis, repeating the edge pixels outwards. */
function blurAxis(pixels: Uint8ClampedArray, length: number, step: number, lines: number, lineStep: number) {
  const line = new Uint8ClampedArray(length);
  for (let start = 0; start < lines; start++) {
    for (let channel = 0; channel < 3; channel++) {
      const offset = start * lineStep * 4 + channel;
      for (let i = 0; i < length; i++) line[i] = pixels[offset + i * step * 4];
      for (let i = 0; i < length; i++) {
        let sum = 0;
        for (let d = -RADIUS; d <= RADIUS; d++) sum += line[Math.min(length - 1, Math.max(0, i + d))];
        pixels[offset + i * step * 4] = sum / (RADIUS * 2 + 1);
      }
    }
  }
}

/** Keeps brightness in a middle range, so text stays readable over any card in either theme. */
function limitBrightness(pixels: Uint8ClampedArray) {
  for (let i = 0; i < pixels.length; i += 4) {
    const brightness = 0.21 * pixels[i] + 0.72 * pixels[i + 1] + 0.07 * pixels[i + 2];
    const scale = Math.min(1, BRIGHTEST / Math.max(1, brightness));
    const lift = Math.max(0, DARKEST - brightness);
    for (let c = i; c < i + 3; c++) pixels[c] = pixels[c] * scale + lift;
  }
}

function drawBlurred(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const height = Math.round((WIDTH * image.naturalHeight) / image.naturalWidth);
  canvas.width = WIDTH;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, WIDTH, height);

  const data = context.getImageData(0, 0, WIDTH, height);
  // Three rounds of averaging come out very close to a Gaussian blur.
  for (let round = 0; round < 3; round++) {
    blurAxis(data.data, WIDTH, 1, height, WIDTH);
    blurAxis(data.data, height, WIDTH, WIDTH, 1);
  }
  limitBrightness(data.data);
  context.putImageData(data, 0, 0);
}

/**
 * Fills the page behind everything with the player's namecard, blurred. The blur is worked out
 * once on a tiny copy that the browser stretches, because a CSS blur this size slows scrolling.
 */
export function Backdrop({ card }: { card: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = nameCardUrl(card);
    image
      .decode()
      .then(() => {
        if (cancelled || !ref.current) return;
        drawBlurred(ref.current, image);
        setReady(true);
      })
      // Decoration only, so a missing card just leaves the plain background.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [card]);

  return (
    <div className="backdrop" data-ready={ready} aria-hidden>
      <canvas ref={ref} />
    </div>
  );
}
