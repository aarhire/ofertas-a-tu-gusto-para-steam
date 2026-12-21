// Datos de la tienda por aplicación. Una propiedad ausente nunca equivale a «no».
const Filtros = (() => {
  const flag = x => typeof x === 'boolean' ? x : null;
  const integer = x => Number.isSafeInteger(x) && x >= 0 ? x : null;
  function duration(value) {
    let n = value;
    if (typeof value === 'string') {
      if (!/^\d+$/.test(value)) return null;
      n = Number(value);
    } else if (typeof value !== 'number') return null;
    return Number.isSafeInteger(n) && n > 0 && n <= 1e11 ? n : null;
  }
  function endTime(value) {
    // Steam expresa las fechas de descuento en segundos Unix.
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    return /^\d{10}$/.test(String(value)) ? Number(value) * 1000 : null;
  }

  function reviews(tooltip) {
    const text = String(tooltip || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ');
    const pct = text.match(/(?:^|[^\d.,])(\d{1,3})\s*%/);
    const count = text.match(/(?:^|[^\d.,])(\d{1,3}(?:[.,\s]\d{3})+|\d+)\s+(?:reseñas|(?:user\s+)?reviews|valoraciones)\b/i);
    const n = count && Number(count[1].replace(/\D/g, ''));
    return { pct: pct && +pct[1] <= 100 ? +pct[1] : null, votes: integer(n) };
  }

  function details(item) {
    const categories = item.categories || {}, platforms = item.platforms || {};
    const has = (group, id) => Array.isArray(group) && group.includes(id);
    const player = id => has(categories.supported_player_categoryids, id);
    const controller = id => has(categories.controller_categoryids, id);
    const languages = {};
    if (Array.isArray(item.supported_languages)) {
      for (const lang of item.supported_languages) {
        const code = integer(lang?.elanguage);
        if (code === null || code > 100) continue;
        languages[code] = {
          text: lang.supported === true || lang.subtitles === true ? true :
            lang.supported === false && lang.subtitles === false ? false : null,
          voice: flag(lang.full_audio)
        };
      }
    }
    const deck = platforms.steam_deck_compat_category;
    const option = item.best_purchase_option;
    const ends = Array.isArray(option?.active_discounts) ?
      option.active_discounts.map(d => endTime(d?.discount_end_date)).filter(Boolean) : [];
    const summary = item.reviews?.summary_filtered ?? item.reviews?.summary_unfiltered;
    const votes = integer(summary?.review_count), pct = integer(summary?.percent_positive);
    return {
      languages,
      localCoop: player(39) || flag(item.local_coop),
      onlineCoop: player(38) || flag(item.online_coop),
      multi: player(1) || player(9) || player(38) || player(39) || flag(item.multiplayer),
      pad: controller(28) ? 'full' : controller(18) ? 'partial' : null,
      deck: [null, 'unsupported', 'playable', 'verified'][integer(deck)] ?? null,
      early: flag(item.release?.is_early_access) ?? flag(item.is_early_access),
      linux: flag(platforms.steamos_linux) ?? flag(platforms.linux),
      purchases: has(categories.feature_categoryids, 35) || flag(item.has_in_app_purchases),
      drm: flag(item.has_third_party_drm) ?? (typeof item.drm_notice === 'string' && item.drm_notice.trim() ? true : null),
      durationMinutes: typeof item.duration_minutes === 'number' ? duration(item.duration_minutes) : null,
      endsAt: endTime(option?.discount_end_date) ?? (ends.length ? Math.min(...ends) : null),
      votes, pct: votes > 0 && pct !== null && pct <= 100 ? pct : null
    };
  }

  function enrich(game, info = {}) {
    if (game.bundle) return;
    for (const key of ['votes', 'pct', 'durationMinutes', 'endsAt']) {
      if (game[key] == null && info[key] != null) game[key] = info[key];
    }
    const tags = game.tagList || [];
    const localCoop = info.localCoop ?? (tags.includes('Local Co-Op') || null);
    const onlineCoop = info.onlineCoop ?? (tags.includes('Online Co-Op') || null);
    game.features = {
      ...info, localCoop, onlineCoop,
      multi: info.multi ?? (localCoop || onlineCoop || tags.includes('Multiplayer') || tags.includes('Co-op') || null),
      early: info.early ?? (tags.includes('Early Access') || null),
      pad: info.pad ?? (tags.includes('Controller') ? 'supported' : null),
      linux: info.linux ?? game.linux ?? null,
      drm: info.drm ?? game.drm ?? null,
      purchases: info.purchases ?? game.purchases ?? null
    };
  }

  // Tres estados. Una incompatibilidad conocida prevalece sobre cualquier incógnita.
  function match(game, filters, now) {
    if (game.bundle) return false;
    const f = game.features || {};
    let result = true;
    for (const [key, value] of filters) {
      let ok;
      if (key === 'text' || key === 'voice') ok = f.languages?.[value]?.[key];
      else if (key === 'pad') ok = f.pad == null ? null : value === 'any' || (f.pad === 'supported' ? null : f.pad === value);
      else if (key === 'deck') ok = f.deck == null ? null : f.deck === value || (value === 'playable' && f.deck === 'verified');
      else if (key === 'minReviews') ok = integer(game.votes) === null ? null : game.votes >= +value;
      else if (key === 'duration') ok = !integer(game.durationMinutes) ? null :
        +value < 0 ? game.durationMinutes <= -value : game.durationMinutes >= +value;
      else if (key === 'ends') ok = !integer(game.endsAt) ? null :
        game.endsAt > now && game.endsAt <= now + Number(value) * 3600000;
      else ok = flag(f[key]) === null ? null : f[key] === (value === 'yes');
      if (ok === false) return false;
      if (ok == null) result = null;
    }
    return result;
  }

  // Se compara la propiedad por appid, nunca por nombre ni por tiempo jugado.
  function common(library, others, all) {
    const seen = new Set(), games = [];
    if (!others.length) return games;
    for (const entry of library) {
      const id = String(entry?.appid);
      if (!/^[1-9]\d{0,9}$/.test(id) || seen.has(id)) continue;
      seen.add(id);
      const count = others.reduce((n, ids) => n + Number(ids.has(id)), 0);
      if (!count || (all && count !== others.length)) continue;
      games.push({ id, name: typeof entry.name === 'string' && entry.name.trim() || 'App ' + id,
        owned: true, badge: 'En tu biblioteca y en ' + count + ' de ' + others.length + ' bibliotecas comparadas',
        price: null, url: 'https://store.steampowered.com/app/' + id,
        img: 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/header.jpg' });
    }
    return games;
  }
  return { details, enrich, reviews, endTime, duration, match, common };
})();

if (typeof module !== 'undefined') module.exports = Filtros;
