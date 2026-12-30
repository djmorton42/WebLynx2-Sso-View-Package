/**
 * WebLynx Shared Helper Functions
 *
 * Views read live race data from GET /api/race/race-data. Configuration comes from
 * data.viewConfig (nested) and data.keyValues (flat), published from view.properties
 * and the Event Title / Subtitle UI — not from server-injected VIEW_CONFIG.
 *
 * Usage:
 *   <script src="/views/shared/weblynx-helpers.js"></script>
 *   WebLynx.formatTime(data.currentTime);
 */

window.WebLynx = window.WebLynx || {};

/** Last viewConfig applied from a race-data response (used by lane color helpers). */
WebLynx._viewConfig = {};

/** Last flat keyValues from a race-data response (fallback for interval config keys). */
WebLynx._keyValues = {};

/** Active auto-update timer state (interval adopts the configured viewConfig key). */
WebLynx._autoUpdate = null;

/** Bootstrap poll interval until a viewConfig interval key is available. */
WebLynx.DEFAULT_UPDATE_INTERVAL_MS = 250;

/**
 * Remember and return nested viewConfig from a race-data payload.
 * When the active startAutoUpdate interval config key is present, reschedules the timer.
 * @param {object|null} data
 * @returns {object}
 */
WebLynx.applyViewConfig = function(data) {
  if (data && data.keyValues && typeof data.keyValues === 'object') {
    WebLynx._keyValues = data.keyValues;
  }
  if (data && data.viewConfig && typeof data.viewConfig === 'object') {
    WebLynx._viewConfig = data.viewConfig;
  }
  WebLynx._syncAutoUpdateInterval();
  WebLynx._syncLanguage();
  return WebLynx._viewConfig || {};
};

/**
 * @param {object|null} data optional race-data; falls back to last applied config
 * @returns {object}
 */
WebLynx.getViewConfig = function(data) {
  if (data && data.viewConfig) {
    return data.viewConfig;
  }
  return WebLynx._viewConfig || {};
};

WebLynx.getConfigIntervalMs = function(config, key, fallback) {
  const cfg = config || WebLynx._viewConfig || {};
  let value = Number(cfg[key]);
  if (!Number.isFinite(value) || value <= 0) {
    value = Number((WebLynx._keyValues || {})[key]);
  }
  if (Number.isFinite(value) && value > 0) {
    return value;
  }
  return fallback != null ? fallback : WebLynx.DEFAULT_UPDATE_INTERVAL_MS;
};

WebLynx.getUpdateIntervalMs = function(config, fallback) {
  return WebLynx.getConfigIntervalMs(config, 'slowUpdateInterval', fallback);
};

WebLynx.getLaneColor = function(config, lane) {
  const cfg = config || WebLynx._viewConfig || {};
  return (cfg.laneColors && (cfg.laneColors[lane] ?? cfg.laneColors[String(lane)]))
    || cfg.defaultLaneColor
    || '#333333';
};

WebLynx.getStrokeColor = function(config, lane) {
  const cfg = config || WebLynx._viewConfig || {};
  return (cfg.laneStrokeColors && (cfg.laneStrokeColors[lane] ?? cfg.laneStrokeColors[String(lane)]))
    || cfg.defaultLaneStrokeColor
    || cfg.defaultStrokeColor
    || '#ffffff';
};

/** Shown in place of a lap count once a skater has finished, unless a view passes its own. */
WebLynx.DEFAULT_FINISHED_TEXT = '-';

/**
 * Language
 *
 * The shared "language" view property picks English, French or Bilingual
 * (default English). French text comes from shared/french-text.js; load that
 * file before this one. A missing or empty French entry shows the English.
 */
WebLynx.LANGUAGES = ['english', 'french', 'bilingual'];

/** The configured language: 'english', 'french' or 'bilingual'. */
WebLynx.language = function() {
  const cfg = WebLynx._viewConfig || {};
  const raw = cfg.language !== undefined ? cfg.language : (WebLynx._keyValues || {}).language;
  const value = String(raw || '').trim().toLowerCase();
  return WebLynx.LANGUAGES.indexOf(value) >= 0 ? value : 'english';
};

/** The French entry for key, with {n} replaced by n; '' when there is none. */
WebLynx.fr = function(key, n) {
  const text = (window.FRENCH_TEXT && window.FRENCH_TEXT[key]) || '';
  return n === undefined ? text : text.split('{n}').join(String(n));
};

/**
 * The text to show for one label, as lines: [main] or, when bilingual,
 * [english, french]. French mode shows the French alone.
 */
WebLynx.textLines = function(english, key, n) {
  const french = WebLynx.fr(key, n);
  const language = WebLynx.language();
  if (!french || language === 'english') return [english];
  if (language === 'french') return [french];
  return [english, french];
};

/** One-line label: "English", "Français" or "English · Français". */
WebLynx.bilingual = function(english, key, n) {
  return WebLynx.textLines(english, key, n).join(' · ');
};

/** Two-line label: the French under the English when bilingual. */
WebLynx.stackedText = function(english, key, n) {
  return WebLynx.textLines(english, key, n).join('\n');
};

/**
 * Fill element with lines of text: the first as plain text, each later line
 * in a <span class="alt-line"> (its own line, styled by the view's CSS).
 */
WebLynx.setLines = function(element, lines) {
  element.textContent = lines[0] || '';
  for (let i = 1; i < lines.length; i++) {
    const line = document.createElement('span');
    line.className = 'alt-line';
    line.textContent = lines[i];
    element.appendChild(line);
  }
};

/**
 * Set the language of the template's fixed text. The English in the
 * template is kept, so this can run again when the language changes:
 *   data-fr-inline="key"   "English · Français" on one line
 *   data-fr-stacked="key"  the French on its own line (.alt-line) under the English
 */
WebLynx.applyLanguage = function(root) {
  const scope = root || document;
  scope.querySelectorAll('[data-fr-inline], [data-fr-stacked]').forEach((el) => {
    if (el.dataset.en === undefined) el.dataset.en = el.textContent.trim();
    if (el.dataset.frInline) {
      el.textContent = WebLynx.bilingual(el.dataset.en, el.dataset.frInline);
    } else {
      WebLynx.setLines(el, WebLynx.textLines(el.dataset.en, el.dataset.frStacked));
    }
  });
  document.documentElement.lang = WebLynx.language() === 'french' ? 'fr' : 'en';
};

/** Re-apply the template text when the language property changes. */
WebLynx._appliedLanguage = null;
WebLynx._syncLanguage = function() {
  const language = WebLynx.language();
  if (language === WebLynx._appliedLanguage) return;
  WebLynx._appliedLanguage = language;
  WebLynx.applyLanguage();
};

/**
 * The affiliation to show for a racer, or '' when none is set. WebLynx sends
 * "Unknown" when the affiliation is blank in the FinishLynx data.
 */
WebLynx.affiliationText = function(affiliation) {
  const text = String(affiliation || '').trim();
  return text.toLowerCase() === 'unknown' ? '' : text;
};

/** Fits a racer's affiliation into element, leaving it empty when none is set. */
WebLynx.fitAffiliation = function(element, affiliation) {
  WebLynx.fitOverlayText(element, WebLynx.affiliationText(affiliation), {
    minScale: 0.68,
    allowEmpty: true
  });
};

/**
 * Affiliation logos: <path><affiliation in lower case>.png, or .jpg when there is
 * no .png. When there is no file under the exact name, the name is tried again with
 * periods turned into spaces and runs of spaces made single, so "St. Lawrence",
 * "St Lawrence" and "St.Lawrence" all find "st lawrence.png".
 * The browser can't list a folder, so each file is tried in turn; the answer is
 * kept for the life of the page, so each affiliation is looked up once (refresh the
 * browser source after adding a logo).
 */
WebLynx.AFFILIATION_LOGO_PATH = '/views/shared/logos/';
WebLynx.AFFILIATION_LOGO_EXTENSIONS = ['png', 'jpg'];
WebLynx._affiliationLogoUrls = new Map();     // key -> url, or '' when there is no logo
WebLynx._affiliationLogoLookups = new Map();  // key -> Promise<url or ''>

WebLynx._affiliationLogoKey = function(affiliation, path) {
  const name = String(affiliation || '').trim().toLowerCase();
  return name ? (path || WebLynx.AFFILIATION_LOGO_PATH) + '|' + name : '';
};

/**
 * The logo file names to try for an affiliation, without the extension: the exact
 * name in lower case, then (if different) the same with periods turned into spaces
 * and runs of spaces made single.
 */
WebLynx.affiliationLogoNames = function(affiliation) {
  const exact = String(affiliation || '').trim().toLowerCase();
  if (!exact) {
    return [];
  }
  const loose = exact.replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  return loose && loose !== exact ? [exact, loose] : [exact];
};

/** The logo URL ('' for none) if this affiliation has been looked up, else undefined. */
WebLynx.getKnownAffiliationLogo = function(affiliation, path) {
  const key = WebLynx._affiliationLogoKey(affiliation, path);
  return key ? WebLynx._affiliationLogoUrls.get(key) : '';
};

/** Resolves to the logo URL for an affiliation, or '' when there is no logo file. */
WebLynx.resolveAffiliationLogo = function(affiliation, path) {
  const key = WebLynx._affiliationLogoKey(affiliation, path);
  if (!key) {
    return Promise.resolve('');
  }
  if (WebLynx._affiliationLogoLookups.has(key)) {
    return WebLynx._affiliationLogoLookups.get(key);
  }

  const folder = path || WebLynx.AFFILIATION_LOGO_PATH;
  const urls = [];
  WebLynx.affiliationLogoNames(affiliation).forEach(function(name) {
    WebLynx.AFFILIATION_LOGO_EXTENSIONS.forEach(function(ext) {
      urls.push(folder + encodeURIComponent(name) + '.' + ext);
    });
  });

  function tryLoad(url) {
    return new Promise(function(resolve) {
      const img = new Image();
      img.onload = function() { resolve(url); };
      img.onerror = function() { resolve(''); };
      img.src = url;
    });
  }

  const lookup = urls.reduce(function(found, url) {
    return found.then(function(foundUrl) { return foundUrl || tryLoad(url); });
  }, Promise.resolve('')).then(function(url) {
    WebLynx._affiliationLogoUrls.set(key, url);
    return url;
  });

  WebLynx._affiliationLogoLookups.set(key, lookup);
  return lookup;
};

/** Escape text for safe insertion with innerHTML. */
WebLynx.escapeHtml = function(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Fill meet title / subtitle elements from viewConfig (Event Title / Subtitle UI).
 */
WebLynx.applyMeetIdentity = function(data, titleElementId, subtitleElementId) {
  const config = WebLynx.applyViewConfig(data);
  const titleEl = document.getElementById(titleElementId || 'meet-title');
  const subtitleEl = document.getElementById(subtitleElementId || 'event-subtitle');
  if (titleEl) {
    titleEl.textContent = config.meetTitle || '';
  }
  if (subtitleEl) {
    subtitleEl.textContent = config.eventSubtitle || '';
  }
  return config;
};

/**
 * Relay overlays: map a color name found in the racer name to a lane color.
 */
WebLynx.getLaneColorFromRacerName = function(config, racerName) {
  const cfg = config || WebLynx._viewConfig || {};
  const colorName = WebLynx.extractColorNameFromRacerName(cfg, racerName);
  if (!colorName) {
    return cfg.defaultLaneColor || '#333333';
  }

  const laneColorNames = cfg.laneColorNames || {};
  for (const [laneIndex, configuredColorName] of Object.entries(laneColorNames)) {
    if (String(configuredColorName).toUpperCase() === colorName) {
      return (cfg.laneColors && cfg.laneColors[laneIndex]) || cfg.defaultLaneColor || '#333333';
    }
  }

  return cfg.defaultLaneColor || '#333333';
};

WebLynx.extractColorNameFromRacerName = function(config, racerName) {
  if (!racerName) {
    return null;
  }

  const nameUpper = racerName.toUpperCase();
  const teamMatch = nameUpper.match(/TEAM\s+([A-Z\s]+)/);
  if (teamMatch) {
    return teamMatch[1].trim();
  }

  const laneColorNames = (config || {}).laneColorNames || {};
  const colorNames = Object.values(laneColorNames).map(name => String(name).toUpperCase());

  let bestMatch = null;
  let bestMatchLength = 0;
  for (const colorName of colorNames) {
    if (nameUpper.includes(colorName) && colorName.length > bestMatchLength) {
      bestMatch = colorName;
      bestMatchLength = colorName.length;
    }
  }
  return bestMatch;
};

/**
 * Time Formatting Functions
 */

/** Decimals shown on recorded race times when timePrecision is unset. */
WebLynx.DEFAULT_TIME_PRECISION = 3;

/**
 * Decimals to show on recorded race times (splits, finish times, results), 1-4.
 * Comes from the shared timePrecision view property. The running race clock keeps tenths.
 * @param {object} [config] viewConfig; defaults to the last applied one
 * @returns {number}
 */
WebLynx.getTimePrecision = function(config) {
  const cfg = config || WebLynx._viewConfig || {};
  let value = parseInt(cfg.timePrecision, 10);
  if (!Number.isFinite(value)) {
    value = parseInt((WebLynx._keyValues || {}).timePrecision, 10);
  }
  if (!Number.isFinite(value)) {
    return WebLynx.DEFAULT_TIME_PRECISION;
  }
  return Math.min(4, Math.max(1, value));
};

/** Zero time at the configured precision, e.g. 00:00.000. */
WebLynx.zeroTimeText = function(precision) {
  const digits = precision || WebLynx.getTimePrecision();
  return '00:00.' + '0'.repeat(digits);
};

/** Placeholder for a time not yet known, e.g. --:--.--- at the configured precision. */
WebLynx.missingTimeText = function(precision) {
  const digits = precision || WebLynx.getTimePrecision();
  return '--:--.' + '-'.repeat(digits);
};

/**
 * Formats a FinishLynx TimeSpan string (HH:mm:ss.fffffff) as MM:SS.fff, truncated
 * (never rounded) to the timePrecision view property's number of decimals.
 * @param {string} timeSpanString
 * @param {number} [precision] decimals, 1-4; defaults to the timePrecision view property
 */
WebLynx.formatTime = function(timeSpanString, precision) {
  const digits = precision || WebLynx.getTimePrecision();
  if (!timeSpanString) return WebLynx.zeroTimeText(digits);

  const parts = timeSpanString.split(':');
  if (parts.length !== 3) return WebLynx.zeroTimeText(digits);

  const hours = parseInt(parts[0]) || 0;
  const minutes = parseInt(parts[1]) || 0;
  const secondsParts = parts[2].split('.');
  const seconds = parseInt(secondsParts[0]) || 0;

  const fraction = (secondsParts[1] || '').replace(/\D/g, '').padEnd(7, '0').substring(0, digits);

  const totalMinutes = hours * 60 + minutes;
  const formattedMinutes = totalMinutes.toString().padStart(2, '0');
  const formattedSeconds = seconds.toString().padStart(2, '0');

  return `${formattedMinutes}:${formattedSeconds}.${fraction}`;
};

/**
 * True when a FinishLynx time string is absent or exactly zero (unused / placeholder).
 * @param {string|null|undefined} timeSpanString
 * @returns {boolean}
 */
WebLynx.isMissingRaceTime = function(timeSpanString) {
  if (timeSpanString === null || timeSpanString === undefined) {
    return true;
  }

  const raw = String(timeSpanString).trim();
  if (raw === '') {
    return true;
  }

  const parts = raw.split(':');
  if (parts.length !== 3) {
    return true;
  }

  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  const secondsParts = parts[2].split('.');
  const seconds = parseInt(secondsParts[0], 10) || 0;

  let fractional = 0;
  if (secondsParts[1]) {
    fractional = parseInt(secondsParts[1].replace(/\D/g, '').padEnd(7, '0').substring(0, 7), 10) || 0;
  }

  return hours === 0 && minutes === 0 && seconds === 0 && fractional === 0;
};

/**
 * Start list / results row: official finish time, then cumulative split, else a pending label.
 * @param {object|null|undefined} racer
 * @param {{ pendingLabel?: string }} [options]
 * @returns {{ text: string, pending: boolean }}
 */
WebLynx.getResultsRowTimeDisplay = function(racer, options) {
  options = options || {};
  const pendingLabel = options.pendingLabel || WebLynx.stackedText('Pending', 'pending');

  if (racer && !WebLynx.isMissingRaceTime(racer.finalTime)) {
    return { text: WebLynx.formatTime(racer.finalTime), pending: false };
  }

  if (racer && !WebLynx.isMissingRaceTime(racer.cumulativeSplitTime)) {
    return { text: WebLynx.formatTime(racer.cumulativeSplitTime), pending: false };
  }

  return { text: pendingLabel, pending: true };
};

/**
 * Pulse pending result times from the wall clock.
 * OBS Browser Source advances CSS animation time on its composite clock, so a
 * keyframe pulse runs much faster there than in Chrome. performance.now() stays
 * on real time in both. Call after toggling .is-time-pending.
 */
(function() {
  const PERIOD_MS = 2400;
  const MIN_OPACITY = 0.52;
  const pulsed = new Set();
  let frameId = 0;
  let running = false;

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function clearOpacity(el) {
    el.style.opacity = '';
  }

  function opacityAt(now) {
    const t = (now % PERIOD_MS) / PERIOD_MS;
    const wave = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
    return String(1 - (1 - MIN_OPACITY) * wave);
  }

  function stop() {
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
    pulsed.forEach(clearOpacity);
    pulsed.clear();
    running = false;
  }

  function tick() {
    frameId = 0;
    if (prefersReducedMotion()) {
      stop();
      return;
    }

    const pending = document.querySelectorAll('.final-time.is-time-pending');
    if (!pending.length) {
      stop();
      return;
    }

    const opacity = opacityAt(performance.now());
    const live = new Set();
    for (let i = 0; i < pending.length; i++) {
      const el = pending[i];
      el.style.opacity = opacity;
      live.add(el);
      pulsed.add(el);
    }

    pulsed.forEach(function(el) {
      if (!live.has(el)) {
        clearOpacity(el);
        pulsed.delete(el);
      }
    });

    frameId = requestAnimationFrame(tick);
  }

  WebLynx.syncResultsPendingPulse = function() {
    if (prefersReducedMotion()) {
      stop();
      return;
    }
    if (running) {
      return;
    }
    if (!document.querySelector('.final-time.is-time-pending')) {
      return;
    }
    running = true;
    frameId = requestAnimationFrame(tick);
  };
})();

WebLynx.formatRaceTime = function(timeSpanString) {
  if (!timeSpanString) return '00:00.0';

  const parts = timeSpanString.split(':');
  if (parts.length !== 3) return '00:00.0';

  const hours = parseInt(parts[0]) || 0;
  const minutes = parseInt(parts[1]) || 0;
  const secondsParts = parts[2].split('.');
  const seconds = parseInt(secondsParts[0]) || 0;

  let tenths = 0;
  if (secondsParts[1]) {
    const fractionalPart = secondsParts[1].padEnd(7, '0');
    tenths = Math.floor(parseInt(fractionalPart.substring(0, 1)) || 0);
  }

  const totalMinutes = hours * 60 + minutes;
  const formattedMinutes = totalMinutes.toString().padStart(2, '0');
  const formattedSeconds = seconds.toString().padStart(2, '0');

  return `${formattedMinutes}:${formattedSeconds}.${tenths}`;
};

/**
 * Lap Display Functions
 */

/**
 * @param {string} [finishedText] shown once the skater has finished; defaults to "-".
 */
WebLynx.formatLapsDisplay = function(lapsRemaining, raceStatus, halfLapModeEnabled, hasFirstCrossing, finishedText = WebLynx.DEFAULT_FINISHED_TEXT) {
  if (lapsRemaining === null || lapsRemaining === undefined) {
    return '-';
  }

  let displayValue = lapsRemaining;

  if (halfLapModeEnabled) {
    if (raceStatus === 'NotStarted' || raceStatus === 0) {
      displayValue = lapsRemaining;
    } else if (lapsRemaining % 1 === 0.5) {
      displayValue = Math.floor(lapsRemaining);
    } else {
      displayValue = lapsRemaining - 1;
      if (displayValue < 0) {
        return finishedText;
      }
    }
  } else {
    displayValue = lapsRemaining - 1;
    if (displayValue < 0) {
      return finishedText;
    }
  }

  if (raceStatus === 'Running' || raceStatus === 'Paused' || raceStatus === 'Finished' ||
      raceStatus === 1 || raceStatus === 2 || raceStatus === 3) {
    return Math.floor(displayValue).toString();
  }

  if (displayValue % 1 === 0.5) {
    const wholePart = Math.floor(displayValue);
    return wholePart + ' 1/2';
  }

  return displayValue.toString();
};

/**
 * Like formatLapsDisplay, but returns HTML with the half lap in a .half-lap-fraction span.
 * @param {string} [finishedText] shown once the skater has finished; defaults to "-".
 */
WebLynx.formatLapsDisplayHTML = function(lapsRemaining, raceStatus, halfLapModeEnabled, hasFirstCrossing, finishedText = WebLynx.DEFAULT_FINISHED_TEXT) {
  if (lapsRemaining === null || lapsRemaining === undefined) {
    return '-';
  }

  // finishedText comes from configuration and is returned as HTML.
  finishedText = WebLynx.escapeHtml(finishedText);
  let displayValue = lapsRemaining;

  if (halfLapModeEnabled) {
    if (raceStatus === 'NotStarted' || raceStatus === 0) {
      displayValue = lapsRemaining;
    } else if (lapsRemaining % 1 === 0.5) {
      displayValue = Math.floor(lapsRemaining);
    } else {
      displayValue = lapsRemaining - 1;
      if (displayValue < 0) {
        return finishedText;
      }
    }
  } else {
    displayValue = lapsRemaining - 1;
    if (displayValue < 0) {
      return finishedText;
    }
  }

  if (raceStatus === 'Running' || raceStatus === 'Paused' || raceStatus === 'Finished' ||
      raceStatus === 1 || raceStatus === 2 || raceStatus === 3) {
    return Math.floor(displayValue).toString();
  }

  if (displayValue % 1 === 0.5) {
    const wholePart = Math.floor(displayValue);
    return `${wholePart}<span class="half-lap-fraction">1/2</span>`;
  }

  return displayValue.toString();
};

/**
 * Race Data Functions
 */

/** True while a race-data fetch (and view callback) is in progress. */
WebLynx._raceDataInFlight = false;

WebLynx.fetchRaceData = function(sortBy = 'place') {
  return fetch(`/api/race/race-data?sortBy=${sortBy}`)
    .then(response => {
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.json();
    });
};

WebLynx.updateRaceData = function(callback, sortBy = 'place') {
  if (WebLynx._raceDataInFlight) {
    return;
  }

  WebLynx._raceDataInFlight = true;
  WebLynx.fetchRaceData(sortBy)
    .then(data => {
      WebLynx.applyViewConfig(data);
      callback(data);
    })
    .catch(error => {
      console.error('Error fetching race data:', error);
      callback(null, error);
    })
    .finally(function() {
      WebLynx._raceDataInFlight = false;
      WebLynx._scheduleAutoUpdateTick();
    });
};

/**
 * Video delay for overlays composited on a late camera picture.
 *
 * An HDMI encoder adds a fixed lag to the camera feed while FinishLynx data is live.
 * A view opts in by wrapping its race-data callback with WebLynx.delayRaceData; the
 * callback then receives the poll that arrived videoDelayMs ago (read from viewConfig),
 * with the newest viewConfig and keyValues spliced in. Views that call updateRaceData
 * directly stay live.
 */

/** Largest accepted videoDelayMs. */
WebLynx.MAX_VIDEO_DELAY_MS = 30000;

/** How much poll history the delay buffer keeps, relative to the newest poll. */
WebLynx.VIDEO_DELAY_RETAIN_MS = 30000;

/**
 * videoDelayMs from viewConfig, falling back to the flat keyValues store.
 * Missing, non-numeric, and negative values are 0. The result is clamped to MAX_VIDEO_DELAY_MS.
 * @param {object|null} viewConfig
 * @returns {number} integer milliseconds
 */
WebLynx.readVideoDelayMs = function(viewConfig) {
  let raw = viewConfig ? viewConfig.videoDelayMs : undefined;
  if (raw == null || raw === '') {
    raw = (WebLynx._keyValues || {}).videoDelayMs;
  }
  if (raw == null || raw === '') {
    return 0;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.min(Math.floor(value), WebLynx.MAX_VIDEO_DELAY_MS);
};

/**
 * The buffer entry to present, or null while the buffer is still filling.
 * @param {Array<{receivedAt:number, data:object}>} samples in receive order
 * @param {number} now performance.now()
 * @param {number} delayMs
 * @returns {{receivedAt:number, data:object}|null}
 */
WebLynx._selectDelayedEntry = function(samples, now, delayMs) {
  if (!samples || samples.length === 0) {
    return null;
  }
  if (!(delayMs > 0)) {
    return samples[samples.length - 1];
  }
  // Never paint early: showing the first poll and then seeking back would jump the clock.
  if (now < samples[0].receivedAt + delayMs) {
    return null;
  }
  const cutoff = now - delayMs;
  for (let i = samples.length - 1; i >= 0; i--) {
    if (samples[i].receivedAt <= cutoff) {
      return samples[i];
    }
  }
  return null;
};

/**
 * @param {Array<{receivedAt:number, data:object}>} samples in receive order
 * @param {number} now performance.now()
 * @param {number} delayMs
 * @returns {object|null} the data object to present, or null while the buffer is still filling
 */
WebLynx.selectDelayedSample = function(samples, now, delayMs) {
  const entry = WebLynx._selectDelayedEntry(samples, now, delayMs);
  return entry ? entry.data : null;
};

/**
 * Wrap a race-data callback so it renders the race as of now - videoDelayMs.
 * delayMs 0 forwards each poll immediately. The same historical sample is never
 * presented twice, so the race clock keeps interpolating from its last anchor.
 * @param {function(object|null, Error=):void} present
 * @returns {function(object|null, Error=):void}
 */
WebLynx.delayRaceData = function(present) {
  const samples = [];
  let presented = null;

  return function(data, error) {
    if (error) {
      if (samples.length === 0) {
        present(null, error);
      } else {
        // Keep the delayed picture and clock; one failed poll must not clear the overlay.
        console.warn('Race-data poll failed; holding delayed overlay:', error);
      }
      return;
    }
    if (!data) {
      return;
    }

    const receivedAt = performance.now();
    samples.push({ receivedAt: receivedAt, data: data });
    const oldestKept = receivedAt - WebLynx.VIDEO_DELAY_RETAIN_MS;
    while (samples.length > 1 && samples[0].receivedAt < oldestKept) {
      samples.shift();
    }

    // Read the delay from this poll so a save takes effect on the next response.
    const delayMs = WebLynx.readVideoDelayMs(data.viewConfig);

    if (delayMs === 0) {
      presented = samples[samples.length - 1];
      present(data);
      return;
    }

    const entry = WebLynx._selectDelayedEntry(samples, performance.now(), delayMs);
    if (!entry || entry === presented) {
      return;
    }

    presented = entry;
    present(Object.assign({}, entry.data, {
      viewConfig: data.viewConfig,
      keyValues: data.keyValues
    }));
  };
};

WebLynx.getStatusInfo = function(raceStatus) {
  const statusMap = {
    'NotStarted': { text: 'Ready', class: 'notstarted' },
    'Running': { text: 'Running', class: 'running' },
    'Paused': { text: 'Paused', class: 'paused' },
    'Finished': { text: 'Finished', class: 'finished' },
    '0': { text: 'Ready', class: 'notstarted' },
    '1': { text: 'Running', class: 'running' },
    '2': { text: 'Paused', class: 'paused' },
    '3': { text: 'Finished', class: 'finished' }
  };

  return statusMap[raceStatus] || { text: raceStatus || 'Unknown', class: 'notstarted' };
};

WebLynx.isRaceRunning = function(raceStatus) {
  return raceStatus === 'Running' || raceStatus === 1;
};

WebLynx.isAlphaCode = function(placeText) {
  if (!placeText || placeText.trim() === '') {
    return false;
  }
  return isNaN(parseInt(placeText.trim()));
};

WebLynx.getActiveRacers = function(racers) {
  return racers.filter(racer => racer.lane > 0);
};

/**
 * Client-side sort mirroring GET /api/race/race-data?sortBy=place|lane (RacerSorter).
 * @param {Array<object>} racers
 * @param {string} [sortBy='place']
 * @returns {Array<object>}
 */
WebLynx.sortRacersForDisplay = function(racers, sortBy) {
  const list = (racers || []).slice();
  const mode = String(sortBy || 'place').toLowerCase();

  if (mode === 'lane') {
    return list.sort(function(a, b) { return a.lane - b.lane; });
  }

  function placeTier(racer) {
    if (!racer || !racer.hasPlaceData) {
      return 2;
    }
    const text = String(racer.placeText || '').trim();
    const numeric = parseInt(text, 10);
    if (!isNaN(numeric) && numeric > 0) {
      return 1;
    }
    if (text === '') {
      return 2;
    }
    return 3;
  }

  function comparePlace(a, b) {
    const tierA = placeTier(a);
    const tierB = placeTier(b);
    if (tierA !== tierB) {
      return tierA - tierB;
    }
    if (tierA === 1) {
      return parseInt(a.placeText, 10) - parseInt(b.placeText, 10);
    }
    if (tierA === 3) {
      return String(a.placeText).localeCompare(String(b.placeText));
    }
    return 0;
  }

  return list.sort(function(a, b) {
    const byPlace = comparePlace(a, b);
    if (byPlace !== 0) {
      return byPlace;
    }
    return a.lane - b.lane;
  });
};

/**
 * Race clock fade in/out (hidden at 0:00 on start list, fades in when running, fades out
 * when all racers report 0 laps remaining — no fade-out if lap data is unavailable).
 */
WebLynx._raceClockVisible = {};

WebLynx.isClockAtZero = function(currentTime) {
  if (!currentTime) return true;

  const parts = currentTime.split(':');
  if (parts.length !== 3) return true;

  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  const seconds = parseFloat(parts[2]) || 0;

  return hours === 0 && minutes === 0 && seconds === 0;
};

WebLynx.isRaceArmed = function(data) {
  const notStarted = data.status === 'NotStarted' || data.status === 0;
  return notStarted || WebLynx.isClockAtZero(data.currentTime);
};

/**
 * Stable identity for the current race heat (used to reset per-race UI state).
 */
WebLynx.getRaceIdentity = function(data) {
  const event = data && data.event;
  if (!event) return '';

  return [
    event.eventNumber,
    event.roundNumber,
    event.heatNumber,
    event.eeeRhhName
  ].join('|');
};

/**
 * Fade race content out, hold blank, then fade in when race identity changes.
 * Same-identity updates paint immediately. The first paint has no hold.
 *
 * @param {object} options
 * @param {() => Array<Element|null|undefined>} options.getFadeElements
 * @param {() => void} [options.onBlank] called after fade-out, before the hold
 * @param {number} [options.fadeMs=500]
 * @param {number} [options.holdMs=3000]
 * @param {string} [options.fadedClass='is-race-faded-out']
 * @returns {{ run: function(object, function(object): void): void }}
 */
WebLynx.createRaceIdentityTransition = function(options) {
  options = options || {};
  const fadeMs = Number(options.fadeMs) > 0 ? Number(options.fadeMs) : 500;
  const holdMs = Number(options.holdMs) >= 0 ? Number(options.holdMs) : 3000;
  const fadedClass = options.fadedClass || 'is-race-faded-out';
  const getFadeElements = options.getFadeElements;
  const onBlank = typeof options.onBlank === 'function' ? options.onBlank : null;

  let paintedIdentity = null;
  let busy = false;
  let pending = null;

  function setFaded(faded) {
    const els = typeof getFadeElements === 'function' ? getFadeElements() : [];
    for (let i = 0; i < els.length; i++) {
      if (els[i]) {
        els[i].classList.toggle(fadedClass, !!faded);
      }
    }
  }

  function paintLatest() {
    const job = pending;
    pending = null;
    if (!job) {
      busy = false;
      return;
    }

    paintedIdentity = WebLynx.getRaceIdentity(job.data);
    job.paint(job.data);
    setFaded(true);

    requestAnimationFrame(function() {
      requestAnimationFrame(function() {
        setFaded(false);
        setTimeout(function() {
          busy = false;
          if (!pending) {
            return;
          }

          const nextIdentity = WebLynx.getRaceIdentity(pending.data);
          if (nextIdentity !== paintedIdentity) {
            beginTransition();
            return;
          }

          const sameRaceJob = pending;
          pending = null;
          paintedIdentity = nextIdentity;
          sameRaceJob.paint(sameRaceJob.data);
        }, fadeMs);
      });
    });
  }

  function beginTransition() {
    busy = true;
    setFaded(true);
    setTimeout(function() {
      if (onBlank) {
        onBlank();
      }
      setTimeout(paintLatest, holdMs);
    }, fadeMs);
  }

  return {
    /**
     * @param {object} data race payload
     * @param {function(object): void} paintFn renders the view from data
     */
    run: function(data, paintFn) {
      const identity = WebLynx.getRaceIdentity(data);
      const isFirstPaint = paintedIdentity === null;
      const identityChanged = !isFirstPaint && identity !== paintedIdentity;

      if (busy) {
        pending = { data: data, paint: paintFn };
        return;
      }

      if (!identityChanged) {
        paintedIdentity = identity;
        paintFn(data);
        return;
      }

      // Empty identity → first real heat: paint immediately (view fades in on reveal).
      if (paintedIdentity === '' && identity !== '') {
        paintedIdentity = identity;
        paintFn(data);
        return;
      }

      if (paintedIdentity === null) {
        paintedIdentity = identity;
        paintFn(data);
        return;
      }

      pending = { data: data, paint: paintFn };
      beginTransition();
    }
  };
};

/**
 * Best-effort laps remaining for milestone logic (prefers live count over delayed display).
 * @returns {number|null}
 */
WebLynx.getRacerLapsRemaining = function(racer) {
  if (!racer) return null;

  if (racer.lapsRemaining !== undefined && racer.lapsRemaining !== null) {
    return racer.lapsRemaining;
  }
  if (racer.realLapsRemaining !== undefined && racer.realLapsRemaining !== null) {
    return racer.realLapsRemaining;
  }
  if (racer.actualLapsRemaining !== undefined && racer.actualLapsRemaining !== null) {
    return racer.actualLapsRemaining;
  }
  if (racer.delayedLapsRemaining !== undefined && racer.delayedLapsRemaining !== null) {
    return racer.delayedLapsRemaining;
  }

  return null;
};

/**
 * Milestone / bell-lap card controller for race overlays.
 * Tracks lap thresholds per race and toggles the laps-to-go placard.
 */
WebLynx.createLapsToGoController = function(options) {
  const opts = options || {};
  const milestones = opts.milestones || [25, 20, 15, 10, 5, 3, 1];
  const containerId = opts.containerId || 'bell-lap-container';
  const iconId = opts.iconId || 'bell-lap-icon';
  const textId = opts.textId || 'bell-lap-text';

  let lapsToGoShown = new Set();
  let lapsToGoTimeout = null;
  let maxLapsRemainingSeen = null;
  let previousMinLapsRemaining = null;
  let currentRaceIdentity = null;
  let bellMs = 3000;

  function resetLapsToGoState() {
    lapsToGoShown.clear();
    maxLapsRemainingSeen = null;
    previousMinLapsRemaining = null;

    const container = document.getElementById(containerId);
    if (container) {
      container.classList.remove('show');
    }
    if (lapsToGoTimeout) {
      clearTimeout(lapsToGoTimeout);
      lapsToGoTimeout = null;
    }
  }

  function showLapsToGo(milestone) {
    const container = document.getElementById(containerId);
    const iconEl = document.getElementById(iconId);
    const textEl = document.getElementById(textId);
    if (!container || !textEl) return;

    if (milestone === 1) {
      textEl.textContent = WebLynx.bilingual('Bell Lap', 'bellLap');
      if (iconEl) iconEl.hidden = false;
    } else {
      textEl.textContent = WebLynx.bilingual(milestone + ' Laps to go', 'lapsToGo', milestone);
      if (iconEl) iconEl.hidden = true;
    }

    if (container.classList.contains('show')) {
      container.classList.remove('show');
      void container.offsetWidth;
    }

    requestAnimationFrame(function() {
      container.classList.add('show');
    });
    if (lapsToGoTimeout) clearTimeout(lapsToGoTimeout);
    lapsToGoTimeout = setTimeout(function() {
      container.classList.remove('show');
      lapsToGoTimeout = null;
    }, bellMs);
  }

  function updateFromRaceData(data, viewConfig) {
    const config = viewConfig || {};
    bellMs = (Number(config.bell_lap_duration_seconds) || 3) * 1000;

    const raceIdentity = WebLynx.getRaceIdentity(data);
    const isRaceEnded = data.status === 'Finished' || data.status === 3;
    const isRaceRearmed = WebLynx.isRaceArmed(data);

    if (raceIdentity !== currentRaceIdentity) {
      if (currentRaceIdentity !== null) {
        resetLapsToGoState();
      }
      currentRaceIdentity = raceIdentity;
    }

    if (isRaceEnded || isRaceRearmed) {
      resetLapsToGoState();
      return;
    }

    if (!WebLynx.isRaceRunning(data.status)) {
      return;
    }

    const activeRacers = WebLynx.getActiveRacers(data.racers);
    let minLapsRemaining = null;
    let maxLapsRemaining = null;

    activeRacers.forEach(function(racer) {
      const realLapsRemaining = WebLynx.getRacerLapsRemaining(racer);
      if (realLapsRemaining === null) return;

      if (minLapsRemaining === null || realLapsRemaining < minLapsRemaining) {
        minLapsRemaining = realLapsRemaining;
      }
      if (maxLapsRemaining === null || realLapsRemaining > maxLapsRemaining) {
        maxLapsRemaining = realLapsRemaining;
      }
    });

    if (maxLapsRemaining !== null) {
      maxLapsRemainingSeen = maxLapsRemainingSeen === null
        ? maxLapsRemaining
        : Math.max(maxLapsRemainingSeen, maxLapsRemaining);
    }

    if (minLapsRemaining === null || maxLapsRemainingSeen === null) {
      return;
    }

    const prevMin = previousMinLapsRemaining;
    previousMinLapsRemaining = minLapsRemaining;

    if (prevMin === null) {
      return;
    }

    for (const n of milestones) {
      if (n > maxLapsRemainingSeen) continue;
      if (prevMin > n && minLapsRemaining <= n && !lapsToGoShown.has(n)) {
        lapsToGoShown.add(n);
        showLapsToGo(n);
        break;
      }
    }
  }

  return {
    reset: resetLapsToGoState,
    update: updateFromRaceData,
    show: showLapsToGo,
    testLapsToGo: function(milestone) {
      lapsToGoShown.clear();
      showLapsToGo(milestone);
    },
    testBellLap: function() {
      lapsToGoShown.clear();
      showLapsToGo(1);
    }
  };
};

WebLynx.allRacersHaveNoLapsRemaining = function(racers) {
  const activeRacers = WebLynx.getActiveRacers(racers);
  if (activeRacers.length === 0) return false;

  return activeRacers.every(racer => {
    const laps = racer.lapsRemaining;
    if (laps === null || laps === undefined) return false;
    return laps <= 0;
  });
};

WebLynx.shouldShowRaceClock = function(data) {
  if (!WebLynx.isRaceRunning(data.status)) return false;
  if (WebLynx.isClockAtZero(data.currentTime)) return false;
  if (WebLynx.allRacersHaveNoLapsRemaining(data.racers)) return false;
  return true;
};

/** Per-element clock state for rAF interpolation between server syncs. */
WebLynx._raceClockStates = {};

/** Active requestAnimationFrame id for the shared clock loop (null when idle). */
WebLynx._raceClockRafId = null;

/**
 * Parses an API TimeSpan string (HH:MM:SS.fffffff) to milliseconds.
 * @returns {number|null}
 */
WebLynx.parseRaceTimeToMs = function(timeSpanString) {
  if (!timeSpanString) return null;

  const parts = timeSpanString.split(':');
  if (parts.length !== 3) return null;

  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  const seconds = parseFloat(parts[2]);
  if (!Number.isFinite(seconds)) return null;

  return Math.round(((hours * 3600) + (minutes * 60) + seconds) * 1000);
};

/**
 * Formats milliseconds as MM:SS.t (matches formatRaceTime tenths display).
 */
WebLynx.formatRaceTimeFromMs = function(totalMs) {
  if (!Number.isFinite(totalMs) || totalMs < 0) return '00:00.0';

  const totalTenths = Math.floor(totalMs / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const hoursComponent = Math.floor(totalSeconds / 3600);
  const minutesComponent = Math.floor((totalSeconds % 3600) / 60);
  const displayMinutes = hoursComponent * 60 + minutesComponent;

  return `${String(displayMinutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
};

/**
 * Lap speed (race_overlay)
 *
 * The lapSpeedDisplay view property is Off, "On (111m track)" or "On (100m track)".
 * When on, the overlay alternates each skater's last lap time with the speed it
 * implies, switching every lapSpeedRotationSeconds.
 */
WebLynx.LAP_SPEED_TRACKS = [
  { pattern: /111/, meters: 111.12 },
  { pattern: /100/, meters: 100 }
];

WebLynx.DEFAULT_LAP_SPEED_ROTATION_SECONDS = 3;

/**
 * Track length in metres for the lapSpeedDisplay setting, or null when speed is off.
 * The 111m option uses the standard short track lap of 111.12 m.
 * @param {object} [config]
 * @returns {number|null}
 */
WebLynx.getLapSpeedTrackMeters = function(config) {
  const cfg = config || WebLynx._viewConfig || {};
  const raw = cfg.lapSpeedDisplay !== undefined ? cfg.lapSpeedDisplay : (WebLynx._keyValues || {}).lapSpeedDisplay;
  const value = String(raw == null ? '' : raw).trim();
  if (!/^on\b/i.test(value)) {
    return null;
  }
  const track = WebLynx.LAP_SPEED_TRACKS.find(t => t.pattern.test(value));
  return track ? track.meters : null;
};

/** Seconds each of lap time and speed stays on screen; at least 1. */
WebLynx.getLapSpeedRotationSeconds = function(config) {
  const cfg = config || WebLynx._viewConfig || {};
  let value = Number(cfg.lapSpeedRotationSeconds);
  if (!Number.isFinite(value) || value <= 0) {
    value = Number((WebLynx._keyValues || {}).lapSpeedRotationSeconds);
  }
  if (!Number.isFinite(value) || value <= 0) {
    return WebLynx.DEFAULT_LAP_SPEED_ROTATION_SECONDS;
  }
  return Math.max(1, value);
};

/**
 * Speed in km/h over the skater's last lap, or null when it can't be trusted.
 * The first split is skipped: in a half-lap race (500m, 1500m) it covers only part of a lap.
 * @param {object} racer race-data racer with lastSplitTime and cumulativeSplitTime
 * @param {number} trackMeters
 * @returns {number|null}
 */
WebLynx.getLapSpeedKmh = function(racer, trackMeters) {
  if (!racer || !Number.isFinite(trackMeters) || trackMeters <= 0) {
    return null;
  }
  const lapMs = WebLynx.parseRaceTimeToMs(racer.lastSplitTime);
  const totalMs = WebLynx.parseRaceTimeToMs(racer.cumulativeSplitTime);
  if (!lapMs || lapMs <= 0 || !totalMs || totalMs - lapMs < 1) {
    return null;
  }
  return (trackMeters / (lapMs / 1000)) * 3.6;
};

/** e.g. "41.3 km/h" */
WebLynx.formatSpeedKmh = function(kmh) {
  return `${kmh.toFixed(1)} km/h`;
};

/**
 * True during the half of the rotation that shows speed. Driven by the wall clock so
 * every skater's card switches together.
 * @param {number} rotationSeconds
 * @param {number} [nowMs]
 */
WebLynx.isLapSpeedPhase = function(rotationSeconds, nowMs) {
  const periodMs = rotationSeconds * 1000;
  const now = nowMs != null ? nowMs : Date.now();
  return Math.floor(now / periodMs) % 2 === 1;
};

/** Sets textContent only when the value changes (avoids redundant paints). */
WebLynx.setTextIfChanged = function(element, text) {
  if (element && element.textContent !== text) {
    element.textContent = text;
  }
};

/**
 * Relay member labels for a roster array from the race API.
 * Unknown ids (blank names) are shown as the id.
 * options.lastNameOnly: live overlay. Otherwise "First Last".
 */
WebLynx.collectRelayRosterNames = function(roster, options) {
  if (!Array.isArray(roster) || roster.length === 0) {
    return [];
  }

  const lastNameOnly = !!(options && options.lastNameOnly);
  const names = [];
  for (let i = 0; i < roster.length; i++) {
    const member = roster[i] || {};
    const first = String(member.firstName || '').trim();
    const last = String(member.lastName || '').trim();
    const id = String(member.id || '').trim();
    const label = lastNameOnly
      ? (last || id)
      : ((first + ' ' + last).trim() || id);
    if (label) {
      names.push(label);
    }
  }
  return names;
};

WebLynx.formatRelayRoster = function(roster, options) {
  return WebLynx.collectRelayRosterNames(roster, options).join(', ');
};

/**
 * Relay roster as display lines (e.g. two skater names per line on start lists).
 * options.namesPerLine: max names joined on each line; default is all on one line.
 */
WebLynx.formatRelayRosterLines = function(roster, options) {
  const opts = options || {};
  const names = WebLynx.collectRelayRosterNames(roster, opts);
  if (names.length === 0) {
    return [];
  }

  const namesPerLine = Number(opts.namesPerLine);
  const chunk = namesPerLine > 0 ? namesPerLine : names.length;
  const lines = [];
  for (let i = 0; i < names.length; i += chunk) {
    lines.push(names.slice(i, i + chunk).join(', '));
  }
  return lines;
};

// Text is sized by measuring it, so text sized before a web font finishes
// loading is sized for the fallback font: too small, or clipped. Fit it again
// whenever fonts finish loading. Font files load only once some text needs
// them, so this can happen well after the first race is shown.
WebLynx._fittedTextElements = new Set();

WebLynx._trackFittedText = function(element) {
  if (!document.fonts || typeof document.fonts.addEventListener !== 'function') {
    return;
  }

  if (!WebLynx._fittedTextListening) {
    WebLynx._fittedTextListening = true;
    document.fonts.addEventListener('loadingdone', WebLynx._refitTextAfterFontLoad);
  }

  WebLynx._fittedTextElements.add(element);
  if (WebLynx._fittedTextElements.size > 200) {
    WebLynx._fittedTextElements.forEach(function(el) {
      if (!el.isConnected) WebLynx._fittedTextElements.delete(el);
    });
  }
};

WebLynx._refitTextAfterFontLoad = function() {
  WebLynx._fittedTextElements.forEach(function(element) {
    if (!element.isConnected) {
      WebLynx._fittedTextElements.delete(element);
      return;
    }
    const args = element._fitOverlayArgs;
    element._fitOverlayCacheKey = null;
    WebLynx.fitOverlayText(element, args.text, args.options);
  });
};

/**
 * Fits overlay label text inside its column: shrinks font size to stay on one line,
 * then wraps up to two lines at the minimum size if still too long.
 */
WebLynx.fitOverlayText = function(element, text, options) {
  if (!element) return;

  element._fitOverlayArgs = { text: text, options: options };
  WebLynx._trackFittedText(element);

  const opts = options || {};
  const minScale = opts.minScale != null ? opts.minScale : 0.72;
  const maxLines = opts.maxLines != null ? opts.maxLines : 2;
  const value = text || (opts.allowEmpty ? '' : '-');

  if (!value) {
    element.textContent = '';
    element.classList.remove('fit-text--wrap');
    element.style.display = '';
    element._fitOverlayCacheKey = null;
    return;
  }

  const width = element.clientWidth;

  if (width <= 0) {
    element.textContent = value;
    requestAnimationFrame(function() {
      WebLynx.fitOverlayText(element, text, options);
    });
    return;
  }

  const cacheKey = value + '|' + width;
  if (element._fitOverlayCacheKey === cacheKey) {
    return;
  }

  element.textContent = value;
  element.classList.remove('fit-text--wrap');
  element.style.fontSize = '';
  element.style.whiteSpace = '';
  element.style.overflow = '';
  element.style.textOverflow = '';
  element.style.display = '';
  element.style.webkitLineClamp = '';
  element.style.webkitBoxOrient = '';

  const maxFontSize = parseFloat(getComputedStyle(element).fontSize);
  const minFontSize = Math.max(9, maxFontSize * minScale);

  function applySingleLine(fontSizePx) {
    element.style.fontSize = fontSizePx + 'px';
    element.style.whiteSpace = 'nowrap';
    element.style.overflow = 'hidden';
    element.style.textOverflow = 'clip';
    element.style.display = '';
    element.style.webkitLineClamp = '';
    element.style.webkitBoxOrient = '';
    return element.scrollWidth <= element.clientWidth + 0.5;
  }

  function applyWrapped(fontSizePx) {
    element.style.fontSize = fontSizePx + 'px';
    element.style.whiteSpace = 'normal';
    element.style.display = '-webkit-box';
    element.style.webkitBoxOrient = 'vertical';
    element.style.webkitLineClamp = String(maxLines);
    element.style.overflow = 'hidden';
    element.style.textOverflow = 'ellipsis';
    element.classList.add('fit-text--wrap');
  }

  if (applySingleLine(maxFontSize)) {
    element._fitOverlayCacheKey = cacheKey;
    return;
  }

  let low = minFontSize;
  let high = maxFontSize;
  let bestFit = null;

  while (high - low > 0.25) {
    const mid = (low + high) / 2;
    if (applySingleLine(mid)) {
      bestFit = mid;
      low = mid;
    } else {
      high = mid;
    }
  }

  if (bestFit != null) {
    applySingleLine(bestFit);
  } else {
    applyWrapped(minFontSize);
  }

  element._fitOverlayCacheKey = cacheKey;
};

WebLynx._ensureRaceClockAnimation = function() {
  if (WebLynx._raceClockRafId != null) return;

  const tick = function(now) {
    WebLynx._raceClockRafId = null;
    let continueAnim = false;

    for (const id of Object.keys(WebLynx._raceClockStates)) {
      const state = WebLynx._raceClockStates[id];
      if (!state.interpolating || !state.element) continue;

      const elapsed = now - state.anchorPerf;
      const text = WebLynx.formatRaceTimeFromMs(state.anchorMs + elapsed);
      WebLynx.setTextIfChanged(state.element, text);
      continueAnim = true;
    }

    if (continueAnim) {
      WebLynx._raceClockRafId = requestAnimationFrame(tick);
    }
  };

  WebLynx._raceClockRafId = requestAnimationFrame(tick);
};

/**
 * Syncs clock anchor from server race-data and runs smooth rAF updates while the race is running.
 *
 * @param {object} data race-data payload
 * @param {string} [clockElementId='race-clock']
 * @param {object} [options]
 * @param {boolean} [options.manageVisibility=true] fade/show logic for broadcast overlays
 */
WebLynx.syncRaceClockFromServer = function(data, clockElementId, options) {
  const id = clockElementId || 'race-clock';
  const opts = options || {};
  const manageVisibility = opts.manageVisibility !== false;
  const clockEl = document.getElementById(id);
  if (!clockEl || !data) return;

  let state = WebLynx._raceClockStates[id];
  if (!state) {
    state = { element: clockEl, anchorMs: 0, anchorPerf: 0, interpolating: false };
    WebLynx._raceClockStates[id] = state;
  }
  state.element = clockEl;

  if (manageVisibility && WebLynx.isRaceArmed(data)) {
    WebLynx._raceClockVisible[id] = false;
    clockEl.classList.remove('visible');
    state.interpolating = false;
    WebLynx.setTextIfChanged(clockEl, WebLynx.formatRaceTime(data.currentTime));
    return;
  }

  const serverMs = WebLynx.parseRaceTimeToMs(data.currentTime);
  const running = WebLynx.isRaceRunning(data.status);
  let visible = true;

  if (manageVisibility) {
    const shouldShow = WebLynx.shouldShowRaceClock(data);
    if (shouldShow !== WebLynx._raceClockVisible[id]) {
      WebLynx._raceClockVisible[id] = shouldShow;
      clockEl.classList.toggle('visible', shouldShow);
    }
    visible = shouldShow;
  }

  if (running && serverMs != null && visible) {
    state.anchorMs = serverMs;
    state.anchorPerf = performance.now();
    state.interpolating = true;
    WebLynx.setTextIfChanged(clockEl, WebLynx.formatRaceTimeFromMs(serverMs));
    WebLynx._ensureRaceClockAnimation();
  } else {
    state.interpolating = false;
    WebLynx.setTextIfChanged(clockEl, WebLynx.formatRaceTime(data.currentTime));
  }
};

WebLynx.updateRaceClockDisplay = function(data, clockElementId) {
  WebLynx.syncRaceClockFromServer(data, clockElementId, { manageVisibility: true });
};

/**
 * Updates a lap-count element with half-lap HTML or plain text as appropriate.
 */
WebLynx.setLapCountElement = function(element, delayedLapsRemaining, raceStatus, halfLapModeEnabled, hasFirstCrossing) {
  if (!element) return;

  const isHalfLap = delayedLapsRemaining !== null &&
    delayedLapsRemaining !== undefined &&
    delayedLapsRemaining % 1 === 0.5 &&
    (raceStatus === 'NotStarted' || raceStatus === 0);

  if (isHalfLap) {
    element.innerHTML = WebLynx.formatLapsDisplayHTML(
      delayedLapsRemaining,
      raceStatus,
      halfLapModeEnabled,
      hasFirstCrossing
    );
    element.classList.add('half-lap');
  } else {
    element.textContent = WebLynx.formatLapsDisplay(
      delayedLapsRemaining,
      raceStatus,
      halfLapModeEnabled,
      hasFirstCrossing
    );
    element.classList.remove('half-lap');
  }
};

/**
 * Keeps container children aligned with an ordered list, updating rows in place.
 * Trailing elements are removed when the list shrinks; new rows are cloned from
 * templateId. Avoids innerHTML clears that force full layout on every poll.
 *
 * @param {HTMLElement} container
 * @param {Array} items ordered list (e.g. active racers)
 * @param {object} options
 * @param {string} [options.templateId='racer-template']
 * @param {string} [options.baseClassName='racer-stack']
 * @param {number} [options.minCountClass=2]
 * @param {number} [options.maxCountClass=10]
 * @param {string} [options.countClassPrefix='racers-']
 * @param {function(HTMLElement, *, object)} options.updateRow (element, item, context)
 * @param {object} [options.context={}]
 */
WebLynx.syncRacerStack = function(container, items, options) {
  if (!container) return;

  const opts = options || {};
  const templateId = opts.templateId || 'racer-template';
  const baseClassName = opts.baseClassName || 'racer-stack';
  const minCountClass = opts.minCountClass != null ? opts.minCountClass : 2;
  const maxCountClass = opts.maxCountClass != null ? opts.maxCountClass : 10;
  const countClassPrefix = opts.countClassPrefix || 'racers-';
  const updateRow = opts.updateRow;
  const context = opts.context || {};
  const count = items.length;

  container.className = baseClassName;
  if (count >= minCountClass && count <= maxCountClass) {
    container.classList.add(countClassPrefix + count);
  }

  while (container.children.length > count) {
    container.removeChild(container.lastChild);
  }

  const template = document.getElementById(templateId);

  for (let i = 0; i < count; i++) {
    let row = container.children[i];
    if (!row) {
      if (template) {
        container.appendChild(template.content.cloneNode(true));
        row = container.children[i];
      } else {
        row = document.createElement('div');
        container.appendChild(row);
      }
    }

    if (typeof updateRow === 'function') {
      updateRow(row, items[i], context);
    }
  }
};

/**
 * Poll by invoking updateFunction on an interval.
 * Starts with the bootstrap interval (default 250ms). After the first successful
 * race-data response, switches to the configured viewConfig interval key from view.properties
 * when that value is present and positive (default key: slowUpdateInterval).
 *
 * The next tick is scheduled only after the previous fetch and view callback finish,
 * so fast intervals do not stack overlapping requests (which caused stutter at 100ms).
 *
 * Existing views typically define updateFunction as a zero-arg wrapper that calls
 * WebLynx.updateRaceData(...).
 */
WebLynx.startAutoUpdate = function(
  updateFunction,
  interval = WebLynx.DEFAULT_UPDATE_INTERVAL_MS,
  sortBy = 'place',
  intervalConfigKey = 'slowUpdateInterval'
) {
  if (WebLynx._autoUpdate && WebLynx._autoUpdate.timerId != null) {
    clearTimeout(WebLynx._autoUpdate.timerId);
  }

  const state = {
    updateFunction: updateFunction,
    intervalMs: interval || WebLynx.DEFAULT_UPDATE_INTERVAL_MS,
    intervalConfigKey: intervalConfigKey,
    timerId: null
  };

  const scheduleNext = function() {
    state.intervalMs = WebLynx.getConfigIntervalMs(WebLynx._viewConfig, state.intervalConfigKey, state.intervalMs);
    state.timerId = setTimeout(function() {
      state.timerId = null;
      state.updateFunction();
    }, state.intervalMs);
  };

  state.scheduleNext = scheduleNext;
  WebLynx._autoUpdate = state;

  // Initial load; further ticks are scheduled when updateRaceData finishes.
  state.updateFunction();

  return state.timerId;
};

/** Called from updateRaceData.finally to queue the next poll. */
WebLynx._scheduleAutoUpdateTick = function() {
  const state = WebLynx._autoUpdate;
  if (!state || typeof state.scheduleNext !== 'function') {
    return;
  }
  if (state.timerId != null) {
    return;
  }
  state.scheduleNext();
};

/** Reschedule the pending tick when the active interval config key changes mid-wait. */
WebLynx._syncAutoUpdateInterval = function() {
  const state = WebLynx._autoUpdate;
  if (!state || typeof state.scheduleNext !== 'function') {
    return;
  }

  const next = WebLynx.getConfigIntervalMs(
    WebLynx._viewConfig,
    state.intervalConfigKey || 'slowUpdateInterval',
    state.intervalMs
  );
  if (next === state.intervalMs) {
    return;
  }

  state.intervalMs = next;
  if (state.timerId != null) {
    clearTimeout(state.timerId);
    state.timerId = null;
  }
  state.scheduleNext();
};

// Scripts sit at the end of <body>, so the template's fixed text is already there.
WebLynx._syncLanguage();
