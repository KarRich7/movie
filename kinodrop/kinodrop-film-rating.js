/* One five-star value per film, shared by the poster and review composer. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KinoDropFilmRatings = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const rating = value => {
    if (value === '' || value == null || typeof value === 'boolean') return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= .5 && number <= 5 && Number.isInteger(number * 2) ? number : null;
  };
  const distribution = reviews => {
    const votes = reviews.map(review => rating(review.rating)).filter(value => value !== null);
    const values = Array.from({length:10}, (_, index) => (index + 1) / 2);
    return {values, counts:values.map(value => votes.filter(vote => vote === value).length),
      total:votes.length, average:votes.length ? votes.reduce((sum, value) => sum + value, 0) / votes.length : null};
  };
  const create = (filmId, {storage, events}) => {
    const key = `kinodrop-film-rating-${filmId}`, listeners = new Set();
    const read = name => { try { return storage.getItem(name); } catch { return null; } };
    let value = rating(read(key)) || 0;
    const signedIn = () => read('kinodrop_logged_in') === 'true';
    const profileName = () => {
      try {
        const profile = JSON.parse(read('kinodrop-profile:v1'));
        const name = profile?.displayName || profile?.name;
        if (typeof name === 'string' && name.trim()) return name.trim().replace(/\s+/g,' ').slice(0,64);
      } catch {}
      return 'Пользователь';
    };
    const publish = () => listeners.forEach(listener => listener());
    const refresh = () => { value = rating(read(key)) || 0; publish(); };
    const onStorage = event => {
      if (!event.key || [key, 'kinodrop_logged_in', 'kinodrop-profile:v1'].includes(event.key)) refresh();
    };
    events.addEventListener('storage', onStorage);
    return {
      key, get value() { return value; }, get signedIn() { return signedIn(); }, get profileName() { return profileName(); },
      set(next) {
        if (!signedIn() || next !== 0 && rating(next) === null) return false;
        const normalized = next === 0 ? 0 : rating(next);
        try { storage.setItem(key, String(normalized)); } catch { return false; }
        value = normalized; publish(); return true;
      },
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      refresh,
      destroy() { events.removeEventListener('storage', onStorage); listeners.clear(); }
    };
  };
  return {rating, distribution, create};
});
