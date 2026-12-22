export const defaultTheme = { wallpaper: '', wallpaperOpacity: 100, sentBubble: '', receivedBubble: '' };

export function themeOf(user) {
  return {
    wallpaper: user.wallpaper || '',
    wallpaperOpacity: user.wallpaperOpacity ?? 100,
    sentBubble: user.sentBubble || '',
    receivedBubble: user.receivedBubble || '',
  };
}

const keyFor = id => 'chatly.theme.' + id;
const fields = Object.keys(defaultTheme);
const matches = (profile, theme) => fields.every(key => profile[key] === theme[key]);

export async function restoreTheme(user, storage) {
  try {
    const saved = JSON.parse(await storage.get(keyFor(user._id)) || 'null');
    if (!saved) return user;
    // Drop a device override once the server has caught up.
    if (matches(user, saved)) {
      await storage.remove(keyFor(user._id));
      return user;
    }
    if (typeof saved.wallpaper !== 'string' || !Number.isInteger(saved.wallpaperOpacity) ||
        saved.wallpaperOpacity < 0 || saved.wallpaperOpacity > 100 ||
        ![saved.sentBubble, saved.receivedBubble].every(c => typeof c === 'string' && (!c || /^#[a-f0-9]{6}$/i.test(c)))) return user;
    return { ...user, ...themeOf(saved) };
  } catch {
    return user;
  }
}

export async function saveTheme(user, draft, photo, { api, uploadFile, storage }) {
  const path = '/users/me/wallpaper';
  const { wallpaper, ...settings } = draft;
  if (wallpaper.startsWith('color:')) settings.color = wallpaper.slice(6);
  else if (wallpaper.startsWith('preset:')) settings.preset = wallpaper.slice(7);
  else if (!wallpaper) settings.clear = true;

  let response;
  try {
    response = photo ? await uploadFile(path, photo, settings)
      : await api(path, { method: 'PUT', body: settings, timeout: 15000 });
  } catch (err) {
    // Older servers accept only solid colours on PUT and reset via DELETE.
    if (photo || settings.color || err.status !== 400 || !/choose a valid colou?r/i.test(err.message)) throw err;
    if (settings.clear) response = await api(path, { method: 'DELETE' });
  }
  const profile = response?.user;
  if (profile && profile._id !== user._id) throw new Error('Account changed. Please try again.');
  // A picker URI can expire. Only persist the uploaded image URL.
  if (photo && (!profile?.wallpaper || !/^https?:\/\//i.test(profile.wallpaper))) {
    throw new Error('Photo upload did not return a wallpaper. Please try again.');
  }
  const theme = photo ? { ...draft, wallpaper: profile.wallpaper } : draft;
  const localOnly = !profile || !matches(profile, theme);
  if (localOnly) await storage.set(keyFor(user._id), JSON.stringify(theme));
  else await storage.remove(keyFor(user._id)).catch(() => {});
  return { theme, localOnly };
}
