(() => {
  'use strict';

  const normalize = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
  const byTitle = (a, b) => a.title.localeCompare(b.title, 'ru');
  const byRating = (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || byTitle(a, b);
  const yearOf = item => String(item.year ?? '').match(/\b\d{4}\b/)?.[0] || '';
  const titleOf = value => value ? value[0].toLocaleUpperCase('ru') + value.slice(1) : '';
  const sorts = {
    rating: byRating,
    year: (a, b) => (Number(yearOf(b)) || 0) - (Number(yearOf(a)) || 0) || byRating(a, b),
    title: byTitle,
  };
  const services = ['Кинопоиск', 'VK Видео', 'RUTUBE'];
  const rangeOptions = ['9', '8', '7', '6'].map(score => [score, `От ${score} из 10`]);

  function monthlyRank(group) {
    const data = window.KinoDropHomeData || {};
    const releases = window.KinoDropHomeReleases || {};
    const items = [...(data.movies || []), ...(data.series || []),
      ...(window.KinoDropHomeEditorial?.items || []), ...(releases.movies || []), ...(releases.series || [])];
    const names = new Map(items.map(item => [item.id, normalize(item.title)]));
    const ranks = new Map((window.KinoDropHomeMonthly?.[group] || [])
      .map((id, rank) => [names.get(id), rank]).filter(([name]) => name));
    return item => ranks.get(normalize(item.title)) ?? ranks.get(normalize(item.originalTitle)) ?? Infinity;
  }

  function mount(toolbar, group, onChange) {
    const panel = toolbar.querySelector('[data-catalog-filters]');
    const rank = monthlyRank(group);
    const params = new URLSearchParams(location.search);
    const defaults = [
      ['year','Год','Все годы',[]],
      ['score','Оценка','Любая оценка',[...rangeOptions, ['unrated','Без оценки']]],
      ['popularity','Популярность','Любые', [['top','Из топа месяца'], ['top-first','Топ месяца сначала']]],
      ['genre','Жанр','Все жанры',[]],
      ['service','Сервис','Все сервисы',services.map(service => [normalize(service),service])],
      ['more','Ещё','Все карточки',[['trailer','С трейлером'], ['awards','С наградами']]],
    ];
    const selectByKey = new Map();
    const setOptions = (select, optionList, value) => {
      select.replaceChildren(...optionList.map(([key, text]) => new Option(text,key)));
      select.value = optionList.some(([key]) => key === value) ? value : '';
      select.parentElement.toggleAttribute('data-selected', Boolean(select.value));
    };
    for (const [key,label,placeholder,values] of defaults) {
      const field = document.createElement('label');
      field.className = 'catalog-filter';
      const title = document.createElement('span');
      title.textContent = label;
      const select = document.createElement('select');
      select.name = key;
      select.dataset.catalogFilter = key;
      field.append(title,select);
      panel.append(field);
      selectByKey.set(key,{select,placeholder});
      setOptions(select,[['',placeholder],...values],params.get(key));
    }

    function current() {
      return Object.fromEntries([...selectByKey].map(([key,{select}]) => [key,select.value]));
    }

    panel.addEventListener('change', event => {
      event.target.parentElement.toggleAttribute('data-selected', Boolean(event.target.value));
      onChange();
    });

    return {
      updateOptions(items) {
        const years = [...new Set(items.map(yearOf).filter(Boolean))].sort((a,b) => Number(b)-Number(a));
        const genres = [...new Set(items.flatMap(item => item.genres.map(normalize)).filter(Boolean))].sort((a,b) => a.localeCompare(b,'ru'));
        for (const [key, values] of [['year', years.map(year => [year,year])], ['genre', genres.map(genre => [genre,titleOf(genre)])]]) {
          const {select,placeholder} = selectByKey.get(key);
          setOptions(select,[['',placeholder],...values],select.value || (!this.optionsLoaded ? normalize(params.get(key)) : ''));
        }
        this.optionsLoaded ||= items.length > 0;
      },
      apply(items, order = 'rating') {
        const {year, score, popularity, genre, service, more} = current();
        const compare = sorts[order] || byRating;
        return items.filter(item => (
          (!year || yearOf(item) === year) &&
          (!score || (score === 'unrated' ? item.rating == null : item.rating != null && item.rating >= Number(score))) &&
          (popularity !== 'top' || Number.isFinite(rank(item))) &&
          (!genre || item.genres.some(value => normalize(value) === genre)) &&
          (!service || item.services?.some(value => normalize(value) === service)) &&
          (!more || (more === 'trailer' ? item.hasTrailer : item.hasAwards))
        )).sort((a,b) => popularity ? (rank(a)-rank(b)) || compare(a,b) : compare(a,b));
      },
      hasFilters() { return Object.values(current()).some(Boolean); },
      reset() {
        for (const {select} of selectByKey.values()) {
          select.value = '';
          select.parentElement.removeAttribute('data-selected');
        }
      },
      updateURL(url) {
        for (const [key,value] of Object.entries(current())) {
          if (value) url.searchParams.set(key,value);
          else url.searchParams.delete(key);
        }
      },
      popular(items) {
        return items.filter(item => Number.isFinite(rank(item))).sort((a,b) => rank(a)-rank(b) || byRating(a,b));
      },
      genreName() { return titleOf(selectByKey.get('genre').select.value); },
    };
  }

  window.KinoDropCatalogFilters = {mount};
})();
