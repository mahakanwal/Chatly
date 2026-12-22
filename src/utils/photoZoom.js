export const initialZoom = { scale: 1, x: 0, y: 0 };

export function touchFrame(touches, frame) {
  const [a, b = a] = touches;
  return {
    count: touches.length,
    x: (a.locationX + b.locationX - frame.width) / 2,
    y: (a.locationY + b.locationY - frame.height) / 2,
    distance: Math.hypot(a.locationX - b.locationX, a.locationY - b.locationY),
  };
}

export function zoomFrom(start, end, base, frame, image, target) {
  const ratio = start.distance > 0 ? end.distance / start.distance : 1;
  const scale = Math.max(1, Math.min(6, target ?? base.scale * ratio));
  const fit = Math.min(frame.width / image.width, frame.height / image.height);
  function offset(axis, dimension) {
    const limit = Math.max(0, (image[dimension] * fit * scale - frame[dimension]) / 2);
    if (limit === 0) return 0;
    const value = end[axis] - (start[axis] - base[axis]) * scale / base.scale;
    return Math.min(limit, Math.max(-limit, value));
  }
  return scale === 1 ? initialZoom : { scale, x: offset('x','width'), y: offset('y','height') };
}
