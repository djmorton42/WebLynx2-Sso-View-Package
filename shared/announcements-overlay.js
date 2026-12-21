/**
 * Shared announcement + sponsor-banner behaviour for announcements views.
 *
 * Usage:
 *   <script src="/views/shared/weblynx-helpers.js"></script>
 *   <script src="/views/shared/announcements-overlay.js"></script>
 *   <script>
 *     WebLynx.startAnnouncementOverlay({
 *       sponsorJsonPath: '/views/announcements/sponsors/sponsor-text.json'
 *     });
 *   </script>
 */
(function (WebLynx) {
  let venueClockTimer = null;

  function formatVenueClockTime(date) {
    return date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }

  /** A number from the view's properties; the fallback when it is missing or not a number. */
  function getNumberProperty(key, fallback = 0) {
    const cfg = WebLynx._viewConfig || {};
    const kv = WebLynx._keyValues || {};
    const raw = cfg[key] ?? kv[key];
    if (raw === undefined || raw === null || raw === '') {
      return fallback;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  }

  /** Seconds added to local time for display (from announcements view.yaml venue-clock-skew). */
  function getVenueClockSkewSeconds() {
    return getNumberProperty('venue-clock-skew');
  }

  /**
   * Places the announcement from announcement-offset-x (pixels from the screen centre)
   * and announcement-top (pixels from the top), both in the title view.yaml.
   * Sets CSS variables that only views using them (the title view) read; a missing
   * property leaves the stylesheet's default in place.
   */
  function applyAnnouncementPosition() {
    const style = document.documentElement.style;
    const placements = [
      ['announcement-offset-x', '--announcement-offset-x'],
      ['announcement-top', '--announcement-top']
    ];
    placements.forEach(([key, cssVariable]) => {
      const pixels = getNumberProperty(key, null);
      if (pixels === null) {
        style.removeProperty(cssVariable);
      } else {
        style.setProperty(cssVariable, pixels + 'px');
      }
    });
  }

  function venueClockDate(now) {
    const base = now instanceof Date ? now : new Date();
    const skewMs = getVenueClockSkewSeconds() * 1000;
    return new Date(base.getTime() + skewMs);
  }

  function startVenueClock() {
    const clockEl = document.getElementById('venue-clock-time');
    if (!clockEl || venueClockTimer !== null) {
      return;
    }

    function tick() {
      const displayTime = venueClockDate(new Date());
      const formatted = formatVenueClockTime(displayTime);
      WebLynx.setTextIfChanged(clockEl, formatted);
      clockEl.dateTime = displayTime.toISOString();
    }

    tick();
    venueClockTimer = setInterval(tick, 1000);
  }

  function setAnnouncementVisible(visible) {
    const announcementElement = document.getElementById('announcement-message');
    const announcementSection = document.querySelector('.announcement');

    if (announcementSection) {
      if (visible) {
        announcementSection.removeAttribute('hidden');
      } else {
        announcementSection.setAttribute('hidden', '');
      }
    }

    if (!announcementElement) {
      return;
    }

    if (visible) {
      announcementElement.style.display = '';
    } else {
      announcementElement.style.display = 'none';
    }
  }

  function updateAnnouncementData() {
    WebLynx.updateRaceData((data, error) => {
      const announcementElement = document.getElementById('announcement-message');
      if (!announcementElement) {
        return;
      }

      if (error) {
        console.error('Error fetching race data:', error);
        setAnnouncementVisible(false);
        return;
      }

      WebLynx.applyViewConfig(data);
      WebLynx.applyMeetIdentity(data);
      applyAnnouncementPosition();

      if (data.announcementMessage && data.announcementMessage.trim()) {
        // Every line after the first gets the second-line style (.alt-line),
        // like the French under the English on track_maintenance.
        const lines = data.announcementMessage.trim().split(/\r?\n/).map((line) => line.trim());
        WebLynx.setLines(announcementElement, lines);
        announcementElement.className = 'announcement-message';
        setAnnouncementVisible(true);
      } else {
        setAnnouncementVisible(false);
      }
    });
  }

  function initializeSponsorSlides() {
    let currentSlide = 0;
    const slides = document.querySelectorAll('.sponsor-slide');
    const totalSlides = slides.length;

    if (totalSlides === 0) {
      return;
    }

    function rotateSponsorSlides() {
      slides[currentSlide].classList.remove('active');
      currentSlide = (currentSlide + 1) % totalSlides;
      slides[currentSlide].classList.add('active');
    }

    setInterval(rotateSponsorSlides, 5000);
  }

  async function loadSponsorData(sponsorJsonPath) {
    const sponsorsRight = document.querySelector('.sponsors-right');
    const sponsorsBanner = document.querySelector('.sponsors-banner');
    const sponsorsLeft = document.querySelector('.sponsors-left');
    const sponsorTitle = document.querySelector('.sponsor-title');
    const sponsorSlides = document.querySelector('.sponsor-slides');

    try {
      const response = await fetch(sponsorJsonPath);
      if (!response.ok) {
        throw new Error('File not found');
      }

      const data = await response.json();

      if (!data.title || !data.slides || !Array.isArray(data.slides)) {
        throw new Error('Invalid JSON structure');
      }

      if (sponsorTitle) {
        sponsorTitle.textContent = data.title;
      }

      if (sponsorSlides) {
        sponsorSlides.innerHTML = '';
        data.slides.forEach((slide, index) => {
          if (!slide.sponsors || !Array.isArray(slide.sponsors)) {
            return;
          }

          const slideDiv = document.createElement('div');
          slideDiv.className = 'sponsor-slide';
          if (index === 0) {
            slideDiv.classList.add('active');
          }
          slideDiv.setAttribute('data-slide', String(index));

          slide.sponsors.forEach((sponsor) => {
            const sponsorDiv = document.createElement('div');
            sponsorDiv.className = 'sponsor-name';
            sponsorDiv.textContent = sponsor;
            slideDiv.appendChild(sponsorDiv);
          });

          sponsorSlides.appendChild(slideDiv);
        });
      }

      if (sponsorsRight) {
        sponsorsRight.style.display = 'block';
      }
      if (sponsorsBanner) {
        sponsorsBanner.classList.remove('single-column');
      }
      if (sponsorsLeft) {
        sponsorsLeft.classList.remove('full-width');
      }

      initializeSponsorSlides();
    } catch (error) {
      console.log('Sponsor JSON file not found, using single column layout:', error);
      if (sponsorsRight) {
        sponsorsRight.style.display = 'none';
      }
      if (sponsorsBanner) {
        sponsorsBanner.classList.add('single-column');
      }
      if (sponsorsLeft) {
        sponsorsLeft.classList.add('full-width');
      }
    }
  }

  WebLynx.startAnnouncementOverlay = function (options) {
    const opts = options || {};
    startVenueClock();
    WebLynx.startAutoUpdate(
      updateAnnouncementData,
      WebLynx.DEFAULT_UPDATE_INTERVAL_MS,
      'place',
      'slowUpdateInterval'
    );
    if (opts.sponsorJsonPath) {
      loadSponsorData(opts.sponsorJsonPath);
    }
  };
})(window.WebLynx);
