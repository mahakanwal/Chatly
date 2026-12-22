// Only retry the unacknowledged suffix. Each export is released before the next.
export async function submitPhotos(indices, exportPhoto, submit) {
  for (const index of indices) {
    try {
      const { result, caption } = await exportPhoto(index);
      if (!await submit(result, caption.trim(), false, index)) return index;
    } catch {
      return index;
    }
  }
  return null;
}
