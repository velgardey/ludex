import type { PointerEvent } from "react";

function track(event: PointerEvent<HTMLButtonElement>) {
  const button = event.currentTarget;
  if (
    event.pointerType !== "mouse" ||
    document.documentElement.classList.contains("reduce-motion") ||
    !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches
  ) return;

  const rect = button.getBoundingClientRect();
  const height = Math.min(rect.height, rect.width * 1.5);
  const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / height));
  button.style.setProperty("--foil-x", (100 * x).toFixed(1) + "%");
  button.style.setProperty("--foil-y", (100 * y).toFixed(1) + "%");
  button.style.setProperty("--pitch", (5 - 10 * y).toFixed(1) + "deg");
  button.style.setProperty("--yaw", (12 * x - 6).toFixed(1) + "deg");
}

function reset(event: PointerEvent<HTMLButtonElement>) {
  const style = event.currentTarget.style;
  for (const name of ["--foil-x", "--foil-y", "--pitch", "--yaw"]) {
    style.removeProperty(name);
  }
}

export const posterMotion = {
  onPointerMove: track,
  onPointerLeave: reset,
  onPointerCancel: reset,
};
