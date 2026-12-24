/**
 * The largest type scale, from `min` to 1, at which the copy fits its frame.
 * `fits` applies a scale and measures the result. Returns `min` when nothing fits.
 */
export function fitScale(fits: (scale: number) => boolean, min = 0.2): number {
  if (fits(1)) return 1;
  let low = min;
  let high = 1;
  for (let step = 0; step < 7; step += 1) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}
