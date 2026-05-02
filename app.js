(() => {
  const FRAME_COUNT = 120;
  const REASSEMBLY_START = 0.85;
  const canvas = document.getElementById("product-canvas");
  const context = canvas.getContext("2d", { alpha: false });
  const scrolly = document.querySelector(".scrolly");
  const nav = document.querySelector(".product-nav");
  const scenes = [...document.querySelectorAll(".story-scene")];
  const meterProgress = document.getElementById("meter-progress");
  const loadingState = document.getElementById("loading-state");
  const navButtons = [...document.querySelectorAll("[data-scroll-target]")];

  const images = Array.from({ length: FRAME_COUNT }, (_, index) => ({
    src: `assets/frames/frame-${String(index + 1).padStart(3, "0")}.png`,
    image: null,
    requested: false,
    loaded: false,
  }));

  const state = {
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    width: 0,
    height: 0,
    progress: 0,
    targetFrame: 0,
    drawnFrame: -1,
    lastKnownFrame: 0,
    loadedCount: 0,
    raf: 0,
  };

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const easeInOutCubic = (value) =>
    value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;

  function framePath(index) {
    return images[index].src;
  }

  function requestFrame(index) {
    const safeIndex = clamp(Math.round(index), 0, FRAME_COUNT - 1);
    const frame = images[safeIndex];

    if (frame.requested) {
      return frame;
    }

    frame.requested = true;
    const image = new Image();
    image.decoding = "async";
    image.src = framePath(safeIndex);

    image.onload = () => {
      frame.image = image;
      frame.loaded = true;
      state.loadedCount += 1;

      if (safeIndex === state.targetFrame || state.drawnFrame < 0) {
        draw();
      }

      if (state.loadedCount > 16) {
        loadingState.classList.add("is-hidden");
      }
    };

    frame.image = image;
    return frame;
  }

  function nearestLoadedFrame(index) {
    if (images[index]?.loaded) {
      return index;
    }

    for (let offset = 1; offset < FRAME_COUNT; offset += 1) {
      const lower = index - offset;
      const upper = index + offset;

      if (lower >= 0 && images[lower].loaded) {
        return lower;
      }

      if (upper < FRAME_COUNT && images[upper].loaded) {
        return upper;
      }
    }

    return 0;
  }

  function preloadAround(index) {
    for (let offset = -7; offset <= 9; offset += 1) {
      const next = index + offset;

      if (next >= 0 && next < FRAME_COUNT) {
        requestFrame(next);
      }
    }
  }

  function backgroundPreload() {
    let cursor = 0;

    const step = () => {
      let requested = 0;

      while (cursor < FRAME_COUNT && requested < 4) {
        requestFrame(cursor);
        cursor += 1;
        requested += 1;
      }

      if (cursor < FRAME_COUNT) {
        window.setTimeout(step, 80);
      }
    };

    step();
  }

  function playbackProgress(progress) {
    if (progress <= REASSEMBLY_START) {
      return easeInOutCubic(progress / REASSEMBLY_START);
    }

    const reverse = easeInOutCubic((progress - REASSEMBLY_START) / (1 - REASSEMBLY_START));
    return 1 - reverse;
  }

  function updateCanvasSize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;
    context.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    state.drawnFrame = -1;
    draw();
  }

  function imagePlacement(image) {
    const imageRatio = image.width / image.height;
    const canvasRatio = state.width / state.height;
    const isNarrow = state.width < 740;
    const ratioDelta = Math.abs(imageRatio - canvasRatio);
    const baseScale =
      isNarrow || ratioDelta > 0.55
        ? Math.min(state.width / image.width, state.height / image.height)
        : Math.max(state.width / image.width, state.height / image.height);
    const cinematicScale = isNarrow ? 1.08 : 1.015;
    const scale = baseScale * cinematicScale;
    const width = image.width * scale;
    const height = image.height * scale;
    const x = (state.width - width) / 2;
    const y = (state.height - height) / 2;

    return { x, y, width, height, scale };
  }

  function maskWatermark(placement) {
    const watermarkWidth = 172 * placement.scale;
    const watermarkHeight = 86 * placement.scale;
    const x = placement.x + placement.width - watermarkWidth - 18 * placement.scale;
    const y = placement.y + placement.height - watermarkHeight - 2 * placement.scale;
    const gradient = context.createLinearGradient(x, y, x + watermarkWidth, y + watermarkHeight);

    gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
    gradient.addColorStop(0.28, "rgba(0, 0, 0, 0.88)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0.98)");

    context.fillStyle = gradient;
    context.fillRect(x, y, watermarkWidth, watermarkHeight);
  }

  function draw() {
    const frameIndex = nearestLoadedFrame(state.targetFrame);
    const frame = images[frameIndex];

    if (!frame?.image) {
      context.fillStyle = "#000";
      context.fillRect(0, 0, state.width, state.height);
      return;
    }

    if (frameIndex === state.drawnFrame) {
      return;
    }

    const placement = imagePlacement(frame.image);

    context.fillStyle = "#000";
    context.fillRect(0, 0, state.width, state.height);
    context.drawImage(frame.image, placement.x, placement.y, placement.width, placement.height);
    maskWatermark(placement);

    state.drawnFrame = frameIndex;
    state.lastKnownFrame = frameIndex;
  }

  function updateScenes(progress) {
    scenes.forEach((scene) => {
      const start = Number(scene.dataset.start);
      const end = Number(scene.dataset.end);
      const local = clamp((progress - start) / (end - start));
      const fadeIn = clamp(local / 0.22);
      const fadeOut = clamp((1 - local) / 0.22);
      const opacity = Math.min(fadeIn, fadeOut);
      const enterOffset = (1 - fadeIn) * 30;
      const exitOffset = (1 - fadeOut) * -22;
      const y = enterOffset + exitOffset;

      if (scene.classList.contains("scene-center") && window.innerWidth > 860) {
        scene.style.transform = `translate(-50%, ${y}px)`;
      } else {
        scene.style.transform = `translateY(${y}px)`;
      }

      scene.style.opacity = opacity.toFixed(3);
      scene.style.pointerEvents = opacity > 0.6 ? "auto" : "none";
    });
  }

  function calculateProgress() {
    const rect = scrolly.getBoundingClientRect();
    const scrollable = scrolly.offsetHeight - window.innerHeight;
    return clamp(-rect.top / scrollable);
  }

  function updateNav(scrollY) {
    const navProgress = clamp(scrollY / 160);
    document.documentElement.style.setProperty("--nav-progress", navProgress.toFixed(3));
  }

  function update() {
    state.raf = 0;
    state.progress = calculateProgress();
    const productProgress = playbackProgress(state.progress);
    state.targetFrame = Math.round(productProgress * (FRAME_COUNT - 1));
    document.documentElement.style.setProperty("--scroll-progress", state.progress.toFixed(4));

    if (meterProgress) {
      meterProgress.style.width = `${state.progress * 100}%`;
    }

    requestFrame(state.targetFrame);
    preloadAround(state.targetFrame);
    updateScenes(state.progress);
    updateNav(window.scrollY);
    draw();
  }

  function scheduleUpdate() {
    if (!state.raf) {
      state.raf = window.requestAnimationFrame(update);
    }
  }

  function scrollToProgress(progress) {
    const clampedProgress = clamp(progress, 0, 1.25);
    const scrollyTop = window.scrollY + scrolly.getBoundingClientRect().top;
    const scrollyTravel = scrolly.offsetHeight - window.innerHeight;
    const extraTravel = document.body.scrollHeight - scrolly.offsetHeight - scrollyTop;
    const target =
      clampedProgress <= 1
        ? scrollyTop + scrollyTravel * clampedProgress
        : scrollyTop + scrolly.offsetHeight + extraTravel * clamp((clampedProgress - 1) / 0.25);

    window.scrollTo({
      top: target,
      behavior: "smooth",
    });
  }

  navButtons.forEach((button) => {
    button.addEventListener("click", () => {
      scrollToProgress(Number(button.dataset.scrollTarget));
    });
  });

  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", () => {
    updateCanvasSize();
    scheduleUpdate();
  });

  requestFrame(0);
  requestFrame(1);
  requestFrame(2);
  updateCanvasSize();
  backgroundPreload();
  scheduleUpdate();
})();
