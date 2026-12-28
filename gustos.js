// Motor compartido por la página y el aviso diario. No necesita DOM ni almacenamiento.
const Gustos = (() => {
  const broad = new Set(['action', 'adventure', 'casual', 'indie', 'multiplayer',
    'singleplayer', 'simulation', 'strategy', 'rpg', 'free to play']);

  function sample(library, wishIds, now = Date.now()) {
    const top = (field, min, limit) => library
      .filter(g => Number.isFinite(g[field]) && g[field] > min)
      .sort((a, b) => b[field] - a[field]).slice(0, limit);
    const history = top('playtime_forever', 60, 25);
    let recent = top('playtime_2weeks', 0, 10);
    // Si Steam omite los minutos recientes, la fecha solo indica que hubo actividad.
    const dated = !recent.length;
    if (dated) {
      recent = library.filter(g => g.playtime_2weeks == null && Number.isFinite(g.rtime_last_played) &&
        g.rtime_last_played <= now / 1000 && g.rtime_last_played > now / 1000 - 14 * 86400)
        .sort((a, b) => b.rtime_last_played - a.rtime_last_played).slice(0, 10);
    }
    const desired = [...new Set(wishIds)].slice(0, 12).map(appid => ({ appid }));
    return { history, recent, desired, dated };
  }

  // Normalizar cada fuente por separado evita que miles de horas antiguas oculten
  // una afición nueva. Una fuente vacía no resta peso a las que sí tienen datos.
  function learn({ history, recent, desired, dated }, cache, profile = {}) {
    const combined = new Map(), sources = new Map();
    const factors = new Map(profile.factors || []);
    function add(games, field, share, label) {
      if (!share) return;
      const sums = new Map();
      for (const g of games) {
        const time = field ? Math.log1p(g[field] / 60) : 1;
        for (const [t, value] of Object.entries(cache[g.appid]?.tags || {})) {
          if (Number.isFinite(value) && value > 0) sums.set(t, (sums.get(t) || 0) + value * time);
        }
      }
      const peak = Math.max(0, ...sums.values());
      for (const [tag, sum] of sums) {
        const weight = (broad.has(tag.toLowerCase()) ? 0.35 : 1) * (factors.get(tag) ?? 1);
        if (!weight) continue;
        combined.set(tag, (combined.get(tag) || 0) + share * weight * sum / peak);
        if (!sources.has(tag)) sources.set(tag, []);
        sources.get(tag).push(label);
      }
    }
    add(history, 'playtime_forever', profile.history ?? 55, 'historial');
    add(recent, dated ? null : 'playtime_2weeks', profile.recent ?? 30, 'últimas 2 semanas');
    add(desired, null, profile.desired ?? 15, 'wishlist');
    const ranked = [...combined].sort((a, b) => b[1] - a[1]);
    const peak = ranked[0]?.[1] || 1;
    const p = Object.fromEntries(ranked.map(([t, w]) => [t, w / peak]));
    return { p, sources: Object.fromEntries(sources), topTags: ranked.slice(0, 5).map(([t]) => t) };
  }

  // Ambas rutas leen los mismos identificadores de etiqueta y mantienen el orden de Steam.
  async function bulk(ids, dictionary, cc, getJson, onProgress, signal, onItem) {
    const names = new Map(Object.values(dictionary).map(t => [String(t.id), t.name]));
    const out = {}, chunks = [];
    for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
    let next = 0, finished = 0;
    async function worker() {
      while (next < chunks.length) {
        signal?.throwIfAborted();
        const batch = chunks[next++];
        const input = { ids: batch.map(id => ({ appid: +id })),
          context: { language: 'english', country_code: cc, steam_realm: 1 },
          data_request: { include_tag_count: 20 } };
        if (onItem) Object.assign(input.data_request, {
          include_categories: true, include_platforms: true, include_supported_languages: true,
          include_reviews: true, include_release: true
        });
        try {
          const j = await getJson('https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=' + encodeURIComponent(JSON.stringify(input)));
          for (const it of j.response?.store_items || []) {
            const id = String(it?.appid || it?.id);
            if (!batch.includes(id) || (it.success != null && it.success !== 1 && it.success !== true)) continue;
            onItem?.(id, it);
            const list = Array.isArray(it.tags) && it.tags.length ? it.tags.map(x => x?.tagid) : it.tagids;
            if (!Array.isArray(list)) continue;
            const tags = [...new Set(list.map(key => names.get(String(key))).filter(Boolean))];
            if (tags.length) out[id] = tags;
          }
        } catch { /* Conservar las respuestas válidas de los demás lotes. */ }
        signal?.throwIfAborted();
        onProgress?.(++finished / chunks.length, batch, out);
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, chunks.length) }, worker));
    return out;
  }

  function coverage(ids, map) {
    const covered = ids.filter(id => map[id]?.length).length;
    return { covered, complete: ids.length > 0 && covered === ids.length, needsFallback: covered < ids.length * 0.3 };
  }

  function queryTags(p, weights) {
    const top = [...p].filter(([, w]) => w >= 0.25).sort((a, b) => b[1] - a[1]).slice(0, 14);
    const explicit = [...weights].filter(([, w]) => w).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
    return [...new Set([...top, ...explicit].map(([tag]) => tag))];
  }

  function vote(previous, game, sign) {
    const next = { ...previous };
    if (previous[game.id]?.sign === sign) delete next[game.id];
    else next[game.id] = { sign, tags: [...new Set(game.tagList)].slice(0, 6) };
    return next;
  }

  function profile(votes) {
    const weights = new Map();
    for (const { sign, tags } of Object.values(votes)) {
      for (const tag of tags) weights.set(tag, (weights.get(tag) || 0) + sign);
    }
    return weights;
  }

  function preference(game, votes, weights) {
    const direct = votes[game.id]?.sign;
    const matches = game.tagList.slice(0, 6).filter(t => weights.get(t));
    const sum = matches.reduce((n, t) => n + Math.sign(weights.get(t)), 0);
    const delta = direct ? direct * 0.18 : Math.max(-4, Math.min(4, sum)) * 0.03;
    const reason = direct ? 'Tu valoración' : 'Tus preferencias por ' +
      matches.filter(t => Math.sign(weights.get(t)) === Math.sign(sum)).slice(0, 3).join(', ');
    return { delta, reason };
  }

  function apply(game, votes, weights, change) {
    if (game.bundle || game.noData) return;
    change ??= preference(game, votes, weights);
    game.baseScore ??= game.s;
    game.s = Math.min(1, Math.max(0, game.baseScore + change.delta));
    const points = Math.round(game.s * 100) - Math.round(game.baseScore * 100);
    game.adjustment = change.delta ? change.reason + ' (' + (points > 0 ? '+' : '') + points + ' puntos)' : '';
  }

  function model(p, votes, wishIds, sources = {}) {
    const tags = new Map(Object.entries(p).filter(([, w]) => Number.isFinite(w) && w > 0));
    const denom = [...tags.values()].sort((a, b) => b - a).slice(0, 8).reduce((a, b) => a + b, 0);
    const weights = profile(votes);
    return { tags, denom, votes, weights, wishIds, sources, queries: queryTags(tags, weights) };
  }

  function affinity(list, pct, model) {
    if (!list.length || !model.denom) return null;
    const sum = list.reduce((n, t) => n + (model.tags.get(t) || 0), 0);
    const reviews = Number.isFinite(pct) && pct >= 0 && pct <= 100 ? 0.85 + 0.15 * pct / 100 : 1;
    return Math.min(1, sum / model.denom) * reviews;
  }

  function similarity(reference, candidate) {
    const ref = [...new Set((Array.isArray(reference) ? reference : [])
      .filter(t => typeof t === 'string' && t.trim()))].slice(0, 20);
    const cand = [...new Set((Array.isArray(candidate) ? candidate : [])
      .filter(t => typeof t === 'string' && t.trim()))].slice(0, 20);
    if (!ref.length || !cand.length) return { score: 0, shared: [] };
    // Las primeras etiquetas de Steam suelen definir mejor el juego; una
    // coincidencia como «Souls-like» pesa más que varias etiquetas genéricas.
    const weight = (tag, index) => (broad.has(tag.toLowerCase()) ? 0.35 : 1) *
      Math.max(0.15, Math.pow(0.84, index));
    const refWeights = new Map(ref.map((tag, index) => [tag, weight(tag, index)]));
    const candWeights = new Map(cand.map((tag, index) => [tag, weight(tag, index)]));
    const shared = [];
    let overlap = 0, refTotal = 0, candTotal = 0;
    for (const [tag, refWeight] of refWeights) {
      refTotal += refWeight;
      if (candWeights.has(tag)) {
        const both = (refWeight + candWeights.get(tag)) / 2;
        overlap += both;
        shared.push([tag, both]);
      }
    }
    for (const value of candWeights.values()) candTotal += value;
    const score = refTotal && candTotal ? Math.min(1, 2 * overlap / (refTotal + candTotal)) : 0;
    shared.sort((a, b) => b[1] - a[1]);
    return { score, shared: shared.map(([tag]) => tag) };
  }

  function rate(game, model) {
    const { tags, sources, votes, weights, wishIds } = model;
    game.wished = !game.bundle && wishIds.has(game.id);
    let base = affinity(game.tagList, game.pct, model);
    if (game.bundle) {
      const scores = (game.parts || []).map(list => affinity(list, game.pct, model)).filter(s => s !== null);
      base = scores.length ? scores.reduce((sum, s) => sum + s, 0) / scores.length : null;
    }
    const change = game.bundle ? { delta: 0 } : preference(game, votes, weights);
    const compared = game.bundle ? [...new Set((game.parts || []).flat())] : game.tagList;
    game.why = compared.filter(t => tags.has(t)).sort((a, b) => tags.get(b) - tags.get(a)).slice(0, 3)
      .map(t => Object.hasOwn(sources, t) ? t + ' (' + sources[t].join(', ') + ')' : t);
    game.noData = base === null && !change.delta && !game.wished;
    game.adjustment = '';
    game.baseScore = game.noData ? -1 : Math.min(1, (base ?? 0.5) + (game.wished ? 0.1 : 0));
    game.s = game.baseScore;
    apply(game, votes, weights, change);
    const notes = [];
    if (base === null && !game.noData) notes.push('Sin perfil comparable, base neutral del 50 %');
    if (game.wished) notes.push('Wishlist (+' + (Math.round(game.baseScore * 100) - Math.round((base ?? 0.5) * 100)) + ' puntos)');
    game.adjustment = [...notes, game.adjustment].filter(Boolean).join(' · ');
    return game;
  }

  return { vote, profile, apply, sample, learn, bulk, coverage, model, rate, similarity };
})();

if (typeof module !== 'undefined') module.exports = Gustos;
