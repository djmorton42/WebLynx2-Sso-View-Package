/**
 * Start list / results board paint. Same heat: fade out → repaint → fade in when
 * the first place data arrives (no hold). Later result polls update in place.
 *
 *   WebLynx.createStartlistResultsBoard({ resolveLaneColor, demoResultsView, demoRacers });
 *
 * Affiliation logos: when the row template has an <img class="affiliation-logo">,
 * it shows <affiliationLogoPath><affiliation>.png/.jpg (see
 * WebLynx.resolveAffiliationLogo). Rows with a logo get .has-affiliation-logo and
 * the container gets .has-affiliation-logos while any row has one.
 */
(function (WebLynx) {
  const STARTLIST_TO_RESULTS_FADE_MS = 500;

  function defaultResolveLaneColor(config, racer) {
    return WebLynx.getLaneColor(config, racer.lane);
  }

  function getLaneBracketStroke(color) {
    const hex = String(color || '').trim().replace(/^#/, '');
    if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(hex)) {
      return 'rgba(255, 255, 255, 0.44)';
    }

    const normalized = hex.length === 3
      ? hex.split('').map((ch) => ch + ch).join('')
      : hex;
    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    return luminance > 0.62
      ? 'rgba(0, 0, 0, 0.55)'
      : 'rgba(255, 255, 255, 0.44)';
  }

  WebLynx.createStartlistResultsBoard = function (options) {
    options = options || {};
    const resolveLaneColor = typeof options.resolveLaneColor === 'function'
      ? options.resolveLaneColor
      : defaultResolveLaneColor;
    const demoResultsView = !!options.demoResultsView;
    const demoRacers = options.demoRacers || [];
    const templateId = options.templateId || 'result-template';
    const containerId = options.containerId || 'results-container';
    const raceDetailsBarId = options.raceDetailsBarId || 'race-details-bar';
    const badgeSelector = options.badgeSelector || '.unofficial-indicator';
    const sortBy = options.sortBy || 'place';
    const startlistToResultsFadeMs = Number(options.startlistToResultsFadeMs) > 0
      ? Number(options.startlistToResultsFadeMs)
      : STARTLIST_TO_RESULTS_FADE_MS;
    const affiliationLogoPath = options.affiliationLogoPath || WebLynx.AFFILIATION_LOGO_PATH;
    const relayRosterNamesPerLine = Number(options.relayRosterNamesPerLine) > 0
      ? Number(options.relayRosterNamesPerLine)
      : 0;

    let lastHasPlaces = null;
    let startlistFadeBusy = false;
    let startlistFadeQueued = null;
    let raceRevealToken = 0;

    function getTemplate() {
      return document.getElementById(templateId);
    }

    function getContainer() {
      return document.getElementById(containerId);
    }

    function applyTimeCell(timeElement, racer, hasPlaces) {
      const hasAlphaCode = racer.hasPlaceData && WebLynx.isAlphaCode(racer.placeText);

      if (hasPlaces && !hasAlphaCode) {
        const timeDisplay = WebLynx.getResultsRowTimeDisplay(racer);
        timeElement.textContent = timeDisplay.text;
        timeElement.classList.toggle('is-time-pending', timeDisplay.pending);
        timeElement.classList.toggle('is-two-line', timeDisplay.text.indexOf('\n') >= 0);
        if (!timeDisplay.pending) {
          timeElement.style.opacity = '';
        }
        timeElement.hidden = false;
        WebLynx.syncResultsPendingPulse();
        return;
      }

      timeElement.textContent = '';
      timeElement.classList.remove('is-time-pending', 'is-two-line');
      timeElement.style.opacity = '';
      timeElement.hidden = true;
      WebLynx.syncResultsPendingPulse();
    }

    function fitRowText(rowEl, name, affiliation) {
      rowEl._fitText = { name: name, affiliation: affiliation };
      WebLynx.fitOverlayText(rowEl.querySelector('.racer-name'), name);
      WebLynx.fitOverlayText(rowEl.querySelector('.affiliation'), affiliation, { minScale: 0.68 });
    }

    function syncContainerLogoClass(container) {
      if (!container) {
        return false;
      }
      const hadLogos = container.classList.contains('has-affiliation-logos');
      const hasLogos = !!container.querySelector('.result-row.has-affiliation-logo');
      container.classList.toggle('has-affiliation-logos', hasLogos);
      return hadLogos !== hasLogos;
    }

    function showAffiliationLogo(rowEl, logoEl, url) {
      if (url) {
        if (logoEl.getAttribute('src') !== url) {
          logoEl.src = url;
        }
        logoEl.hidden = false;
      } else {
        logoEl.removeAttribute('src');
        logoEl.hidden = true;
      }
      rowEl.classList.toggle('has-affiliation-logo', !!url);
    }

    function applyAffiliationLogo(rowEl, affiliation) {
      const logoEl = rowEl.querySelector('img.affiliation-logo');
      if (!logoEl) {
        return;
      }

      const name = String(affiliation || '').trim();
      rowEl.dataset.logoAffiliation = name;

      const known = WebLynx.getKnownAffiliationLogo(name, affiliationLogoPath);
      if (known !== undefined) {
        showAffiliationLogo(rowEl, logoEl, known);
        return;
      }

      showAffiliationLogo(rowEl, logoEl, '');
      WebLynx.resolveAffiliationLogo(name, affiliationLogoPath).then(function (url) {
        // The row may have been rebuilt or given another skater while we waited.
        if (!rowEl.isConnected || rowEl.dataset.logoAffiliation !== name) {
          return;
        }
        showAffiliationLogo(rowEl, logoEl, url);
        const container = rowEl.parentElement;
        // Styles can make room for logos once any row has one; fit the names to the new widths.
        if (syncContainerLogoClass(container)) {
          container.querySelectorAll('.result-row').forEach(function (row) {
            if (row._fitText) {
              fitRowText(row, row._fitText.name, row._fitText.affiliation);
            }
          });
        }
      });
    }

    // affiliationLogoOpacity: 0-100 (%). affiliationLogoFade: how much of the logo,
    // from its left edge, fades in, 0-100 (%); 0 is no fade.
    function readPercent(config, key, fallback) {
      const raw = config && config[key] !== undefined && config[key] !== ''
        ? config[key]
        : (WebLynx._keyValues || {})[key];
      const value = raw === undefined || raw === '' ? NaN : Number(raw);
      return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : fallback;
    }

    function applyAffiliationLogoStyle(container, config) {
      if (!container) {
        return;
      }
      const opacity = readPercent(config, 'affiliationLogoOpacity', 75);
      const fade = readPercent(config, 'affiliationLogoFade', 100);
      container.style.setProperty('--affiliation-logo-opacity', String(opacity / 100));
      container.style.setProperty('--affiliation-logo-fade', fade + '%');
    }

    function applyRowElement(rowEl, racer, hasPlaces, config) {
      rowEl.dataset.lane = String(racer.lane);

      const positionElement = rowEl.querySelector('.position');
      if (racer.hasPlaceData) {
        positionElement.textContent = racer.placeText;
      } else {
        const laneLines = WebLynx.textLines(`Lane ${racer.lane}`, 'lane', racer.lane);
        positionElement.textContent = laneLines[0];
        if (laneLines[1]) {
          const frenchLine = document.createElement('span');
          frenchLine.className = 'fr-lane';
          frenchLine.textContent = laneLines[1];
          positionElement.appendChild(frenchLine);
        }
      }

      const laneColor = resolveLaneColor(config, racer);
      rowEl.querySelector('.lane-color').style.backgroundColor = laneColor;
      rowEl.style.setProperty('--lane-color', laneColor);
      rowEl.style.setProperty('--lane-bracket-stroke', getLaneBracketStroke(laneColor));

      applyTimeCell(rowEl.querySelector('.final-time'), racer, hasPlaces);

      applyAffiliationLogo(rowEl, racer.affiliation);
      fitRowText(rowEl, racer.name || '-', racer.affiliation || '-');

      const rosterEl = rowEl.querySelector('.roster');
      if (rosterEl) {
        if (relayRosterNamesPerLine > 0 && rosterEl.querySelector('.roster-line')) {
          const lines = WebLynx.formatRelayRosterLines(racer.roster, {
            namesPerLine: relayRosterNamesPerLine
          });
          rosterEl.hidden = lines.length === 0;
          while (rosterEl.querySelectorAll('.roster-line').length < lines.length) {
            const lineEl = document.createElement('div');
            lineEl.className = 'roster-line';
            rosterEl.appendChild(lineEl);
          }
          rosterEl.querySelectorAll('.roster-line').forEach(function (lineEl, index) {
            const lineText = lines[index] || '';
            lineEl.hidden = !lineText;
            if (lineText) {
              WebLynx.fitOverlayText(lineEl, lineText, { minScale: 0.62, maxLines: 1 });
            } else {
              lineEl.textContent = '';
            }
          });
        } else {
          const rosterText = WebLynx.formatRelayRoster(racer.roster);
          rosterEl.hidden = !rosterText;
          if (rosterText) {
            WebLynx.fitOverlayText(rosterEl, rosterText, { minScale: 0.62, maxLines: 1 });
          } else {
            rosterEl.textContent = '';
          }
        }
      }
    }

    function createResultRow(racer, hasPlaces, config) {
      const template = getTemplate();
      const clone = template.content.cloneNode(true);
      const rowEl = clone.querySelector('.result-row');
      applyRowElement(rowEl, racer, hasPlaces, config);
      return clone;
    }

    function setBadgeText(unofficialIndicator, text, hidden) {
      if (!unofficialIndicator) {
        return;
      }
      if (hidden) {
        unofficialIndicator.hidden = true;
        return;
      }
      unofficialIndicator.hidden = false;
      unofficialIndicator.textContent = text;
    }

    function applyContainerLayout(container, racerCount, hasPlaces) {
      container.className = 'results-container';
      if (racerCount >= 1 && racerCount <= 10) {
        container.classList.add(`racers-${racerCount}`);
      }
      container.style.setProperty('--racer-count', String(Math.max(racerCount, 1)));
      container.classList.toggle('startlist-mode', !hasPlaces && racerCount > 0);
      syncContainerLogoClass(container);
    }

    function rebuildBoard(container, sortedRacers, hasPlaces, config, unofficialIndicator, badge) {
      container.innerHTML = '';
      applyContainerLayout(container, sortedRacers.length, hasPlaces);
      setBadgeText(unofficialIndicator, badge.text, badge.hidden);
      sortedRacers.forEach(function (racer) {
        container.appendChild(createResultRow(racer, hasPlaces, config));
      });
      syncContainerLogoClass(container);
    }

    function syncRowsInPlace(container, racers, hasPlaces, config) {
      const byLane = new Map();
      container.querySelectorAll('.result-row').forEach(function (row) {
        byLane.set(row.dataset.lane, row);
      });

      racers.forEach(function (racer) {
        const key = String(racer.lane);
        let rowEl = byLane.get(key);
        if (!rowEl) {
          container.appendChild(createResultRow(racer, hasPlaces, config));
          return;
        }
        applyRowElement(rowEl, racer, hasPlaces, config);
        byLane.delete(key);
      });

      byLane.forEach(function (rowEl) {
        rowEl.remove();
      });

      racers.forEach(function (racer) {
        const row = container.querySelector('.result-row[data-lane="' + racer.lane + '"]');
        if (row) {
          container.appendChild(row);
        }
      });
    }

    function rowsMatchRacers(container, racers) {
      const rows = container.querySelectorAll('.result-row');
      if (rows.length === 0 || rows.length !== racers.length) {
        return false;
      }
      const lanes = new Set(racers.map(function (r) { return String(r.lane); }));
      for (let i = 0; i < rows.length; i++) {
        if (!lanes.has(rows[i].dataset.lane)) {
          return false;
        }
      }
      return true;
    }

    function shouldFadeFromStartlist(container, racers, hasPlaces) {
      if (lastHasPlaces !== false || !hasPlaces) {
        return false;
      }
      return rowsMatchRacers(container, racers);
    }

    function canUpdateRowsInPlace(container, racers, hasPlaces) {
      if (lastHasPlaces === null || lastHasPlaces !== hasPlaces) {
        return false;
      }
      return rowsMatchRacers(container, racers);
    }

    function resolveBadge(hasPlaces, racerCount) {
      if (demoResultsView || hasPlaces) {
        return { text: WebLynx.bilingual('Unofficial Results', 'unofficialResults'), hidden: racerCount === 0 };
      }
      if (racerCount > 0) {
        return { text: WebLynx.bilingual('Startlist', 'startlist'), hidden: false };
      }
      return { text: '', hidden: true };
    }

    function hasDisplayableRace(data) {
      return demoResultsView || !!(data && data.event);
    }

    function getRaceBodyElements() {
      return [
        document.querySelector('.race-details'),
        document.querySelector('.results-section')
      ];
    }

    function setRaceBodyVisible(visible) {
      getRaceBodyElements().forEach(function (el) {
        if (el) {
          el.hidden = !visible;
        }
      });
    }

    function setRaceBodyFaded(faded) {
      getRaceBodyElements().filter(Boolean).forEach(function (el) {
        el.classList.toggle('is-race-faded-out', !!faded);
      });
    }

    function finishRaceReveal(els) {
      els.forEach(function (el) {
        el.style.opacity = '';
        el.classList.remove('is-race-faded-out');
        el.classList.remove('is-race-fading');
      });
    }

    /**
     * Fade the title and rows in from opacity 0 on the wall clock.
     * The load-in keyframes override a CSS opacity transition, and OBS can
     * finish that transition before it shows a frame, so the new start list snaps
     * on at full opacity. Inline opacity from performance.now() stays a 500ms fade.
     */
    function fadeInRaceBody() {
      const els = getRaceBodyElements().filter(Boolean);
      const token = ++raceRevealToken;
      const duration = startlistToResultsFadeMs;

      els.forEach(function (el) {
        el.classList.add('is-race-shown');
        el.classList.add('is-race-fading');
        el.classList.add('is-race-faded-out');
        el.style.opacity = '0';
      });

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finishRaceReveal(els);
        return;
      }

      const start = performance.now();
      function step() {
        if (token !== raceRevealToken) {
          return;
        }
        const t = Math.min(1, (performance.now() - start) / duration);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        els.forEach(function (el) {
          el.style.opacity = String(eased);
        });
        if (t < 1) {
          requestAnimationFrame(step);
          return;
        }
        finishRaceReveal(els);
      }
      requestAnimationFrame(step);
    }

    function clearRaceContent() {
      const container = getContainer();
      if (container) {
        container.innerHTML = '';
        container.className = 'results-container';
        container.style.removeProperty('--racer-count');
        container.classList.remove('startlist-mode');
      }

      const bar = document.getElementById(raceDetailsBarId);
      if (bar) {
        bar.textContent = '';
      }

      const unofficialIndicator = document.querySelector(badgeSelector);
      if (unofficialIndicator) {
        unofficialIndicator.hidden = true;
      }

      lastHasPlaces = null;
      startlistFadeBusy = false;
      startlistFadeQueued = null;
    }

    /**
     * After a race-change fade-out: drop the old board and take the title panel
     * and rows off screen. Leaving them faded-in paints an empty title bar
     * (black panel, red bracket) until the next start list is ready, and that
     * list then appears at full opacity instead of fading in.
     */
    function blankRaceForTransition() {
      clearRaceContent();
      setRaceBodyFaded(true);
      setRaceBodyVisible(false);
    }

    function runStartlistToResultsFade(payload) {
      startlistFadeBusy = true;
      setRaceBodyFaded(true);

      window.setTimeout(function () {
        rebuildBoard(
          payload.container,
          payload.sortedRacers,
          payload.hasPlaces,
          payload.config,
          payload.unofficialIndicator,
          payload.badge
        );
        lastHasPlaces = payload.hasPlaces;

        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            setRaceBodyFaded(false);
            startlistFadeBusy = false;
            if (startlistFadeQueued) {
              const queued = startlistFadeQueued;
              startlistFadeQueued = null;
              paintResults(queued);
            }
          });
        });
      }, startlistToResultsFadeMs);
    }

    function paintResults(data) {
      if (!hasDisplayableRace(data)) {
        clearRaceContent();
        setRaceBodyVisible(false);
        return;
      }

      const revealRaceBody = getRaceBodyElements().some(function (el) { return el && el.hidden; });
      setRaceBodyVisible(true);

      const config = WebLynx.applyViewConfig(data);
      const unofficialIndicator = document.querySelector(badgeSelector);
      const container = getContainer();
      applyAffiliationLogoStyle(container, config);

      let sortedRacers = WebLynx.sortRacersForDisplay(
        data.racers ? WebLynx.getActiveRacers(data.racers) : [],
        sortBy
      );

      if (demoResultsView && sortedRacers.length === 0) {
        sortedRacers = demoRacers;
        document.getElementById(raceDetailsBarId).textContent = 'Demo - Results Preview';
      } else if (data.event) {
        const bar = document.getElementById(raceDetailsBarId);
        if (window.SsoEventDisplay) {
          SsoEventDisplay.applyEventHeading(
            bar,
            data.event.eventNumber || '',
            data.event.eventName,
            'Race Event'
          );
        } else {
          const eventName = data.event.eventName || 'Race Event';
          const eventNumber = data.event.eventNumber || '';
          bar.textContent = eventNumber ? `${eventNumber} - ${eventName}` : eventName;
        }
      }

      const hasPlaces = sortedRacers.some(function (racer) { return racer.hasPlaceData; });
      const badge = resolveBadge(hasPlaces, sortedRacers.length);

      if (shouldFadeFromStartlist(container, sortedRacers, hasPlaces)) {
        const payload = {
          container: container,
          sortedRacers: sortedRacers,
          hasPlaces: hasPlaces,
          config: config,
          unofficialIndicator: unofficialIndicator,
          badge: badge
        };
        if (startlistFadeBusy) {
          startlistFadeQueued = data;
          return;
        }
        runStartlistToResultsFade(payload);
        return;
      }

      if (canUpdateRowsInPlace(container, sortedRacers, hasPlaces)) {
        syncRowsInPlace(container, sortedRacers, hasPlaces, config);
        applyContainerLayout(container, sortedRacers.length, hasPlaces);
        setBadgeText(unofficialIndicator, badge.text, badge.hidden);
      } else {
        rebuildBoard(container, sortedRacers, hasPlaces, config, unofficialIndicator, badge);
      }

      lastHasPlaces = hasPlaces;

      if (revealRaceBody) {
        fadeInRaceBody();
      }
    }

    return {
      paintResults: paintResults,
      clearRaceContent: clearRaceContent,
      blankRaceForTransition: blankRaceForTransition,
      getRaceBodyElements: getRaceBodyElements,
      fadeInRaceBody: fadeInRaceBody,
      resetMorphState: function () {
        lastHasPlaces = null;
        startlistFadeBusy = false;
        startlistFadeQueued = null;
      }
    };
  };
})(window.WebLynx);
