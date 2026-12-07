/**
 * PADURA LIVE - ANTI-RECORDING DETERRENTS & ACCESS SECURITY
 * Enforces dynamic moving watermarks, contextmenu interception,
 * session heartbeats, and audit trail records.
 */

const PaduraSecurity = {
  watermarkInterval: null,
  watermarkGuardInterval: null,
  watermarkObserver: null,
  activeWatermarkId: null,
  heartbeatInterval: null,
  activeBroadcastId: null,

  /**
   * Initialize anti-recording deterrents
   */
  init(watermarkText) {
    this.disableContextMenu();
    this.setupKeyboardProtections();
    if (watermarkText) {
      this.initDynamicWatermark(watermarkText);
    }
  },

  /**
   * Block right-click context menu across viewing elements
   */
  disableContextMenu() {
    document.addEventListener("contextmenu", (e) => {
      // Prevent context menu on player and dashboard media
      if (e.target.closest(".video-player-wrapper") || e.target.closest(".dashboard-main")) {
        e.preventDefault();
        window.showToast("Context menu is disabled for protected university content.", "warning", 2500);
      }
    });
  },

  /**
   * Intercept common developer tool and inspect shortcuts
   */
  setupKeyboardProtections() {
    document.addEventListener("keydown", (e) => {
      // Disable Ctrl+S / Cmd+S (Save Page)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        window.showToast("Saving page is disabled.", "warning", 2000);
      }
      // Disable Ctrl+U / Cmd+U (View Source)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "u") {
        e.preventDefault();
        window.showToast("Source inspection is restricted.", "warning", 2000);
      }
    });
  },

  /**
   * Dynamic moving watermark system
   * Moves smoothly to randomized coordinate quadrants every 20 seconds.
   * Visible in standard and HTML5 Fullscreen mode!
   */
  initDynamicWatermark(customIdentifier) {
    const wrapper = document.getElementById("video-player-wrapper");
    if (!wrapper || !customIdentifier) return;

    this.activeWatermarkId = customIdentifier;

    // Clean up previous timers/observers (important when parents switch child tabs)
    clearInterval(this.watermarkInterval);
    clearInterval(this.watermarkGuardInterval);
    if (this.watermarkObserver) {
      this.watermarkObserver.disconnect();
      this.watermarkObserver = null;
    }

    const formatTimestamp = () =>
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

    const buildBadgeText = () =>
      `PADURA LIVE | ${this.activeWatermarkId} | ${formatTimestamp()}`;

    // Build a faint repeating SVG tile so the student ID covers the whole frame
    const buildTiledDataUri = (idText) => {
      const safeId = String(idText).replace(/[<>&"']/g, "");
      const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180">` +
        `<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" ` +
        `transform="rotate(-24 160 90)" fill="rgba(255,255,255,0.08)" ` +
        `font-family="monospace" font-size="14" font-weight="700" letter-spacing="1">` +
        `PADURA LIVE • ${safeId}` +
        `</text></svg>`;
      return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
    };

    const ensureWatermarkElements = () => {
      // 1. Ensure tiled full-frame overlay exists and is visible
      let tileEl = document.getElementById("player-watermark-grid");
      if (!tileEl || !wrapper.contains(tileEl)) {
        tileEl = document.createElement("div");
        tileEl.id = "player-watermark-grid";
        wrapper.appendChild(tileEl);
      }
      tileEl.style.setProperty("position", "absolute", "important");
      tileEl.style.setProperty("inset", "0", "important");
      tileEl.style.setProperty("pointer-events", "none", "important");
      tileEl.style.setProperty("user-select", "none", "important");
      tileEl.style.setProperty("z-index", "14", "important");
      tileEl.style.setProperty("display", "block", "important");
      tileEl.style.setProperty("visibility", "visible", "important");
      tileEl.style.setProperty("opacity", "1", "important");
      tileEl.style.setProperty("background-image", buildTiledDataUri(this.activeWatermarkId), "important");
      tileEl.style.setProperty("background-repeat", "repeat", "important");

      // 2. Ensure moving watermark badge exists and has not been hidden or altered
      let badgeEl = document.getElementById("player-watermark");
      if (!badgeEl || !wrapper.contains(badgeEl)) {
        badgeEl = document.createElement("div");
        badgeEl.id = "player-watermark";
        badgeEl.className = "player-watermark";
        wrapper.appendChild(badgeEl);
      }
      badgeEl.style.setProperty("display", "block", "important");
      badgeEl.style.setProperty("visibility", "visible", "important");
      badgeEl.style.setProperty("pointer-events", "none", "important");
      badgeEl.style.setProperty("user-select", "none", "important");
      badgeEl.style.setProperty("z-index", "15", "important");

      const expectedText = buildBadgeText();
      if (badgeEl.textContent !== expectedText) {
        badgeEl.textContent = expectedText;
      }

      const computedOpacity = parseFloat(window.getComputedStyle(badgeEl).opacity);
      if (isNaN(computedOpacity) || computedOpacity < 0.3) {
        badgeEl.style.setProperty("opacity", "0.45", "important");
      }

      return badgeEl;
    };

    const moveWatermark = () => {
      const badgeEl = ensureWatermarkElements();
      const randomX = Math.floor(Math.random() * 60) + 6;  // 6% to 65%
      const randomY = Math.floor(Math.random() * 68) + 8;  // 8% to 75%
      const randomOpacity = (Math.random() * 0.25 + 0.35).toFixed(2);

      badgeEl.textContent = buildBadgeText();
      badgeEl.style.setProperty("left", `${randomX}%`, "important");
      badgeEl.style.setProperty("top", `${randomY}%`, "important");
      badgeEl.style.setProperty("opacity", randomOpacity, "important");

      if (this.watermarkObserver) this.watermarkObserver.takeRecords();
    };

    // Initial render
    moveWatermark();

    // Relocate moving badge on configured interval
    this.watermarkInterval = setInterval(
      moveWatermark,
      window.PADURA_CONFIG.WATERMARK_INTERVAL_MS
    );

    // Watch for DevTools deletion, hiding, or text edits
    this.watermarkObserver = new MutationObserver(() => {
      ensureWatermarkElements();
      this.watermarkObserver.takeRecords();
    });

    this.watermarkObserver.observe(wrapper, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
      attributeFilter: ["style", "class", "hidden"],
    });

    // Backup integrity check every 2 seconds (catches external stylesheet overrides)
    this.watermarkGuardInterval = setInterval(ensureWatermarkElements, 2000);
  },

  /**
   * Start 30-second heartbeat ping for viewing audit log
   */
  startViewingHeartbeat(broadcastId) {
    this.activeBroadcastId = broadcastId;
    this.stopViewingHeartbeat();

    const client = window.getSupabaseClient();
    if (!client || !broadcastId) return;

    const sendHeartbeat = async () => {
      try {
        await client.rpc("log_viewing_heartbeat", {
          p_broadcast_id: this.activeBroadcastId,
          p_duration_increment: 30,
          p_user_agent: navigator.userAgent,
        });
      } catch (err) {
        console.warn("Heartbeat ping error:", err.message);
      }
    };

    // First ping immediately
    sendHeartbeat();
    // Subsequent pings every 30 seconds
    this.heartbeatInterval = setInterval(sendHeartbeat, window.PADURA_CONFIG.HEARTBEAT_INTERVAL_MS);
  },

  /**
   * Stop viewing heartbeat (when stream paused or navigated away)
   */
  stopViewingHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  },
};

window.PaduraSecurity = PaduraSecurity;
