/**
 * M3DL Exercise Visualization Module v2
 * Handles exercise images, equipment images, full-screen preview,
 * lazy loading, skeleton loaders, image caching, and future media types.
 * 
 * Image Priority:
 *   1. Exercise-specific image (exercise.imageUrl)
 *   2. Equipment image (equipment name → file lookup)
 *   3. Muscle illustration (muscle name → svg/ file)
 *   4. Placeholder — only for machine exercises, NOT free weights
 * 
 * Free Weight exercises: NO image container displayed.
 * Image containers ONLY when actual machine/equipment image exists.
 * 
 * Future Ready:
 *   Supports adding video, GIF, and 3D model support without
 *   changing existing components — just add to MEDIA_TYPE_HANDLERS.
 */
(function (global) {
  'use strict';

  // ============================================================
  // FREE WEIGHT / BODYWIGHT KEYWORDS
  // If equipment matches these, NO image container is shown
  // ============================================================
  const FREE_WEIGHT_KEYWORDS = [
    'dumbbell', 'barbell', 'ez bar', 'ez curl', 'curl bar',
    'bodyweight', 'body weight', 'free weight', 'freeweight',
    'kettlebell', 'medicine ball', 'wall ball',
    'bench', 'flat bench', 'incline bench', 'decline bench',
    'olympic bar', 'trap bar', 'hex bar',
    'cable', 'band', 'resistance band',
  ];

  function isFreeWeight(equipment) {
    if (!equipment) return true; // No equipment = free weight / bodyweight
    const key = equipment.trim().toLowerCase();
    return FREE_WEIGHT_KEYWORDS.some(kw => key.includes(kw));
  }

  // ============================================================
  // MACHINE TYPE MAPPING
  // ============================================================
  const MACHINE_TYPE_MAP = {
    'machine': ['machine', 'press machine', 'pulldown machine', 'row machine', 'extension machine', 'curl machine', 'fly machine', 'squat machine', 'hack squat', 'leg press', 'pec deck', 'pullover', 'ab crunch', 'knee raise', 'calf', 'dip machine', 'shoulder press', 't-bar row', 'seated row', 'high row', 'lat pulldown', 'incline chest press', 'chest press', 'leg extension', 'leg curl', 'hip adductor', 'rotary torso', 'reverse fly', 'belt squat', 'pendulum squat', 'pull-up', 'assisted'],
    'cable': ['cable', 'crossover', 'cable tower', 'cable machine'],
    'smith machine': ['smith machine'],
    'plate loaded': ['plate loaded', 'hammer strength'],
    'cardio': ['treadmill', 'stair master', 'orbitrek', 'elliptical', 'bike', 'rower'],
  };

  function getMachineType(equipment) {
    if (!equipment) return null;
    const key = equipment.trim().toLowerCase();
    for (const [type, keywords] of Object.entries(MACHINE_TYPE_MAP)) {
      if (keywords.some(kw => key.includes(kw))) return type;
    }
    return null;
  }

  // ============================================================
  // EQUIPMENT IMAGE MAP
  // Only machine/cable/plate-loaded equipment that has actual images
  // ============================================================
  const EQUIPMENT_IMAGE_MAP = (function () {
    const map = {
      // ---- Chest Machines ----
      'chest press machine': 'Chest Press Machine.webp',
      'chest press': 'Chest Press Machine.webp',
      'incline chest press machine': 'Incline Chest Press Machine.jpg',
      'incline chest press': 'Incline Chest Press Machine.jpg',
      'pec deck fly machine': 'Pec Deck Fly Machine.jpg',
      'pec deck': 'Pec Deck Fly Machine.jpg',
      'pec deck fly': 'Pec Deck Fly Machine.jpg',

      // ---- Back Machines ----
      'lat pulldown machine': 'Lat Pulldown Machine.jpg',
      'lat pulldown': 'Lat Pulldown Machine.jpg',
      'lat pull down': 'Lat Pulldown Machine.jpg',
      'high row machine': 'High Row Machine.png',
      'high row': 'High Row Machine.png',
      'seated low row': 'Seated Low Row.jpg',
      'seated row': 'Seated Low Row.jpg',
      't-bar row machine': 'T-Bar Row Machine.jpg',
      't bar row machine': 'T-Bar Row Machine.jpg',
      't-bar row': 'T-Bar Row Machine.jpg',
      't bar row': 'T-Bar Row Machine.jpg',
      'pullover machine': 'Pullover Machine.jpg',
      'pullover': 'Pullover Machine.jpg',
      'assisted pull-up machine': 'Assisted Pull-Up Machine.webp',
      'assisted pull up machine': 'Assisted Pull-Up Machine.webp',
      'assisted pull-up': 'Assisted Pull-Up Machine.webp',

      // ---- Leg Machines ----
      'leg extension': 'Leg Extension.jpg',
      'leg extension machine': 'Leg Extension.jpg',
      'lying leg curl machine': 'Lying Leg Curl Machine.jpg',
      'lying leg curl': 'Lying Leg Curl Machine.jpg',
      'standing leg curl': 'Standing Leg Curl.jpg',
      'supported leg curl': 'supported Leg Curl.jpg',
      'leg press': 'leg press v1.webp',
      'leg press machine': 'leg press v2.webp',
      'hack squat': 'Hack Squat.jpg',
      'hack squat machine': 'Hack Squat.jpg',
      'belt squat': 'Belt Squat.jpg',
      'pendulum squat': 'Pendulum squat.png',
      'seated calf': 'Seated Calf.jpg',
      'seated calf raise': 'Seated Calf.jpg',
      'hip adductor machine': 'Hip Adductor Machine.jpg',
      'hip adductor': 'Hip Adductor Machine.jpg',
      'pure hip thrust': 'pure hip thrust.jpg',
      'hip thrust': 'pure hip thrust.jpg',

      // ---- Shoulder Machines ----
      'shoulder press machine': 'Shoulder Press Machine.jpg',
      'shoulder press': 'Shoulder Press Machine.jpg',

      // ---- Cable Machines ----
      'cable crossover station': 'Cable Crossover Station.jpg',
      'cable crossover': 'Cable Crossover Station.jpg',
      'cable machine': 'Cable Machine.jpg',
      'cable tower': 'Cable Tower.jpg',

      // ---- Ab / Core Machines ----
      'ab crunch machine': 'Ab Crunch Machine.jpg',
      'crunch machine': 'Ab Crunch Machine.jpg',
      'rotary torso machine': 'Rotary Torso Machine.jpg',
      'rotary torso': 'Rotary Torso Machine.jpg',
      'knee raise machine': 'KNEE RAISE.png',
      'knee raise': 'KNEE RAISE.png',
      'captains chair': 'KNEE RAISE.png',

      // ---- Other Machines ----
      'dip machine': 'dip machine.jpg',
      'dip': 'dip machine.jpg',
      'reverse fly': 'Reverse Fly.jpg',
      'reverse fly machine': 'Reverse Fly.jpg',
      'kickback': 'KICKBACK.jpg',

      // ---- Cardio ----
      'treadmill': 'treadmill.jpg',
      'stair master': 'stair master.jpg',
      'orbitrek': 'orbitrek.jpg',
      'elliptical': 'orbitrek.jpg',
    };
    return map;
  })();

  // ============================================================
  // MUSCLE ILLUSTRATION MAP
  // ============================================================
  const MUSCLE_IMAGE_MAP = (function () {
    const map = {
      'chest': 'svg/chest.png',
      'صدر': 'svg/chest.png',
      'pectoral': 'svg/chest.png',
      'shoulders': 'svg/shoulders.jpg',
      'shoulder': 'svg/shoulders.jpg',
      'أكتاف': 'svg/shoulders.jpg',
      'deltoid': 'svg/shoulders.jpg',
      'biceps': 'svg/bicebs.png',
      'بايسبس': 'svg/bicebs.png',
      'triceps': 'svg/bicebs.png',
      'legs': 'svg/leg.png',
      'quadriceps': 'svg/leg.png',
      'hamstrings': 'svg/leg.png',
      'glutes': 'svg/leg.png',
      'calves': 'svg/calves.png',
      'abs': 'svg/abs.png',
      'abdominals': 'svg/abs.png',
      'core': 'svg/abs.png',
      'بطن': 'svg/abs.png',
    };
    return map;
  })();

  // ============================================================
  // IMAGE CACHE
  // ============================================================
  const imageCache = new Map();
  const CACHE_PREFIX = 'm3dl_img_';

  function getCachedUrl(url) {
    if (imageCache.has(url)) return imageCache.get(url);
    try {
      const cached = localStorage.getItem(CACHE_PREFIX + btoa(url));
      if (cached) {
        imageCache.set(url, cached);
        return cached;
      }
    } catch (e) { }
    return null;
  }

  function setCachedUrl(url) {
    imageCache.set(url, url);
    try {
      localStorage.setItem(CACHE_PREFIX + btoa(url), url);
    } catch (e) { }
  }

  // Preload frequently used machine images
  const PRELOAD_MACHINES = [
    'Chest Press Machine.webp',
    'Leg Extension.jpg',
    'Lat Pulldown Machine.jpg',
    'Pec Deck Fly Machine.jpg',
    'Shoulder Press Machine.jpg',
    'Hack Squat.jpg',
    'Leg Extension.jpg',
    'Seated Low Row.jpg',
  ];

  function preloadImages() {
    PRELOAD_MACHINES.forEach(src => {
      const img = new Image();
      img.src = src;
    });
  }

  // ============================================================
  // MEDIA TYPE HANDLERS (Future Ready)
  // ============================================================
  const MEDIA_TYPE_HANDLERS = {
    image: {
      render: function (src, container, options) {
        return renderImage(src, container, options);
      },
      canHandle: function (url) {
        return /\.(png|jpg|jpeg|webp|gif|svg|avif|bmp)(\?.*)?$/i.test(url);
      },
    },
  };

  // ============================================================
  // RESOLVE IMAGE URL (Priority system)
  // Returns null if free weight (no image should be shown)
  // ============================================================
  function resolveImageUrl(exercise) {
    if (!exercise) return null;

    const ex = exercise.exercise || exercise;
    const equipment = ex.equipment || exercise.equipment;

    // Priority 1: Exercise-specific image (only if NOT free weight or if explicit machine)
    if (ex.imageUrl) {
      if (ex.imageUrl.startsWith('http') || ex.imageUrl.startsWith('data:')) {
        return ex.imageUrl;
      }
      return ex.imageUrl;
    }

    // Free weight check — DO NOT show image container for free weights
    if (isFreeWeight(equipment)) return null;

    // Priority 2: Equipment image (only for machines with actual image files)
    if (equipment) {
      const key = equipment.trim().toLowerCase();
      if (EQUIPMENT_IMAGE_MAP[key]) return EQUIPMENT_IMAGE_MAP[key];
      // Partial match
      for (const [mapKey, mapVal] of Object.entries(EQUIPMENT_IMAGE_MAP)) {
        if (key.includes(mapKey) || mapKey.includes(key)) return mapVal;
      }
    }

    // Priority 3: Muscle illustration (only for non-free-weight)
    const muscle = ex.primaryMuscle || ex.muscle || exercise.muscle || exercise.primaryMuscle;
    if (muscle) {
      const mKey = muscle.trim().toLowerCase();
      if (MUSCLE_IMAGE_MAP[mKey]) return MUSCLE_IMAGE_MAP[mKey];
      for (const [mapKey, mapVal] of Object.entries(MUSCLE_IMAGE_MAP)) {
        if (mKey.includes(mapKey) || mapKey.includes(mKey)) return mapVal;
      }
    }

    // Priority 4: Placeholder — only if this is a machine exercise
    // Free weights already returned null above
    return 'svg/exercise.png';
  }

  // ============================================================
  // CHECK IF EXERCISE HAS AN IMAGE
  // ============================================================
  function hasExerciseImage(exercise) {
    return resolveImageUrl(exercise) !== null;
  }

  // ============================================================
  // GET EQUIPMENT INFO BADGES
  // ============================================================
  function getEquipmentInfo(exercise) {
    const ex = exercise.exercise || exercise;
    const equipment = ex.equipment || exercise.equipment;
    if (!equipment || isFreeWeight(equipment)) return null;

    const machineType = getMachineType(equipment);
    const muscle = ex.primaryMuscle || ex.muscle || exercise.muscle || exercise.primaryMuscle;

    return {
      name: equipment,
      type: machineType || 'جهاز',
      muscle: muscle || '--',
      difficulty: ex.difficulty || exercise.difficulty || '--',
    };
  }

  // ============================================================
  // RENDER IMAGE WITH SKELETON LOADER
  // ============================================================
  function renderImage(src, container, options) {
    options = options || {};

    const skeleton = document.createElement('div');
    skeleton.className = 'm3dl-visual-skeleton';
    skeleton.style.cssText = `
      width: 100%;
      aspect-ratio: ${options.aspectRatio || '16/9'};
      background: linear-gradient(90deg, var(--panel-soft, #f1f5f9) 25%, var(--border, #e2e8f0) 50%, var(--panel-soft, #f1f5f9) 75%);
      background-size: 200% 100%;
      animation: m3dlSkeletonShimmer 1.5s ease-in-out infinite;
      border-radius: ${options.borderRadius || '12px'};
      display: flex;
      align-items: center;
      justify-content: center;
    `;

    const img = document.createElement('img');
    img.className = 'm3dl-visual-image';
    img.alt = options.alt || 'Exercise image';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.style.cssText = `
      width: 100%;
      height: auto;
      aspect-ratio: ${options.aspectRatio || '16/9'};
      object-fit: ${options.objectFit || 'contain'};
      object-position: center;
      border-radius: ${options.borderRadius || '12px'};
      background: var(--panel, #fff);
      display: none;
      cursor: ${options.clickable !== false ? 'pointer' : 'default'};
      transition: opacity 0.3s ease;
    `;

    const skeletonIcon = document.createElement('span');
    skeletonIcon.className = 'm3dl-visual-skeleton-icon';
    skeletonIcon.innerHTML = '🏋️';
    skeletonIcon.style.cssText = 'font-size: 32px; opacity: 0.3;';
    skeleton.appendChild(skeletonIcon);

    container.innerHTML = '';
    container.appendChild(skeleton);
    container.appendChild(img);
    container.style.position = 'relative';
    container.style.overflow = 'hidden';
    container.style.borderRadius = options.borderRadius || '12px';

    // Check cache
    const cachedUrl = getCachedUrl(src);
    if (cachedUrl) {
      img.src = cachedUrl;
      img.onload = function () {
        skeleton.style.display = 'none';
        img.style.display = 'block';
        img.style.opacity = '0';
        requestAnimationFrame(() => { img.style.opacity = '1'; });
      };
      img.onerror = function () {
        setCachedUrl(src, null);
        loadImageFresh();
      };
      if (img.complete && img.naturalWidth > 0) {
        skeleton.style.display = 'none';
        img.style.display = 'block';
        img.style.opacity = '1';
      }
      return img;
    }

    function loadImageFresh() {
      const preloader = new Image();
      preloader.crossOrigin = 'anonymous';
      preloader.onload = function () {
        img.src = preloader.src;
        skeleton.style.display = 'none';
        img.style.display = 'block';
        img.style.opacity = '0';
        requestAnimationFrame(() => { img.style.opacity = '1'; });
        setCachedUrl(src);
      };
      preloader.onerror = function () {
        skeleton.innerHTML = '';
        skeleton.style.background = 'var(--panel-soft, #f1f5f9)';
        skeleton.style.animation = 'none';
        skeleton.innerHTML = '<span style="font-size:40px;opacity:0.3;">🏋️</span>';
      };
      preloader.src = src;
    }

    loadImageFresh();
    return img;
  }

  // ============================================================
  // FULL-SCREEN PREVIEW
  // ============================================================
  let fullscreenOverlay = null;
  let fullscreenImage = null;
  let fullscreenTouchStartX = 0;
  let fullscreenTouchStartY = 0;
  let fullscreenDeltaX = 0;
  let fullscreenDeltaY = 0;
  let fullscreenIsSwiping = false;
  let fullscreenScale = 1;
  let fullscreenLastScale = 1;
  let fullscreenTranslateX = 0;
  let fullscreenTranslateY = 0;
  let fullscreenLastTranslateX = 0;
  let fullscreenLastTranslateY = 0;
  let fullscreenPinchStartDist = 0;

  function openFullscreen(src, alt) {
    closeFullscreen();

    fullscreenOverlay = document.createElement('div');
    fullscreenOverlay.className = 'm3dl-fullscreen-overlay';
    fullscreenOverlay.style.cssText = `
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.92);
      z-index: 100000;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: zoom-in;
      touch-action: none;
      animation: m3dlFadeIn 0.2s ease;
    `;

    const closeBtn = document.createElement('button');
    closeBtn.className = 'm3dl-fullscreen-close';
    closeBtn.innerHTML = '✕';
    closeBtn.style.cssText = `
      position: absolute; top: 16px; left: 16px;
      width: 40px; height: 40px; border: none; border-radius: 50%;
      background: rgba(255,255,255,0.15); color: #fff;
      font-size: 20px; cursor: pointer; z-index: 100001;
      display: flex; align-items: center; justify-content: center;
    `;
    closeBtn.addEventListener('click', closeFullscreen);
    closeBtn.addEventListener('touchstart', function (e) { e.stopPropagation(); closeFullscreen(); });

    const imgContainer = document.createElement('div');
    imgContainer.style.cssText = `max-width: 95vw; max-height: 95vh; display: flex; align-items: center; justify-content: center; overflow: hidden;`;

    fullscreenImage = document.createElement('img');
    fullscreenImage.src = src;
    fullscreenImage.alt = alt || 'Exercise';
    fullscreenImage.draggable = false;
    fullscreenImage.style.cssText = `max-width: 100%; max-height: 100%; object-fit: contain; user-select: none; -webkit-user-drag: none; transform: scale(1) translate(0,0); transition: transform 0.2s ease;`;

    imgContainer.appendChild(fullscreenImage);
    fullscreenOverlay.appendChild(closeBtn);
    fullscreenOverlay.appendChild(imgContainer);
    document.body.appendChild(fullscreenOverlay);

    fullscreenOverlay.addEventListener('click', function (e) {
      if (e.target === fullscreenOverlay) closeFullscreen();
    });

    // Touch: swipe, pinch, double-tap
    fullscreenOverlay.addEventListener('touchstart', function (e) {
      if (e.touches.length === 1) {
        fullscreenTouchStartX = e.touches[0].clientX;
        fullscreenTouchStartY = e.touches[0].clientY;
        fullscreenIsSwiping = true;
        fullscreenDeltaX = 0; fullscreenDeltaY = 0;
        fullscreenImage.style.transition = 'none';
      } else if (e.touches.length === 2) {
        fullscreenIsSwiping = false;
        fullscreenPinchStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        fullscreenLastScale = fullscreenScale;
        fullscreenLastTranslateX = fullscreenTranslateX; fullscreenLastTranslateY = fullscreenTranslateY;
      }
    }, { passive: true });

    fullscreenOverlay.addEventListener('touchmove', function (e) {
      if (e.touches.length === 1 && fullscreenIsSwiping) {
        fullscreenDeltaX = e.touches[0].clientX - fullscreenTouchStartX;
        fullscreenDeltaY = e.touches[0].clientY - fullscreenTouchStartY;
        fullscreenImage.style.transform = `scale(${fullscreenScale}) translate(${(fullscreenTranslateX + fullscreenDeltaX / fullscreenScale)}px, ${(fullscreenTranslateY + fullscreenDeltaY / fullscreenScale)}px)`;
      } else if (e.touches.length === 2) {
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const pinchScale = dist / fullscreenPinchStartDist;
        fullscreenScale = Math.max(0.5, Math.min(5, fullscreenLastScale * pinchScale));
        fullscreenImage.style.transform = `scale(${fullscreenScale}) translate(${fullscreenTranslateX}px, ${fullscreenTranslateY}px)`;
      }
    }, { passive: true });

    fullscreenOverlay.addEventListener('touchend', function (e) {
      if (fullscreenIsSwiping && Math.abs(fullscreenDeltaY) > 100) { closeFullscreen(); return; }
      if (fullscreenIsSwiping && Math.abs(fullscreenDeltaX) > 100 && Math.abs(fullscreenDeltaY) < 50) { closeFullscreen(); return; }
      fullscreenTranslateX += fullscreenDeltaX / fullscreenScale;
      fullscreenTranslateY += fullscreenDeltaY / fullscreenScale;
      fullscreenImage.style.transition = 'transform 0.2s ease';
      fullscreenImage.style.transform = `scale(${fullscreenScale}) translate(${fullscreenTranslateX}px, ${fullscreenTranslateY}px)`;
      fullscreenDeltaX = 0; fullscreenDeltaY = 0; fullscreenIsSwiping = false;
    }, { passive: true });

    let lastTap = 0;
    fullscreenOverlay.addEventListener('touchend', function (e) {
      const now = Date.now();
      if (now - lastTap < 300 && now - lastTap > 0) {
        if (fullscreenScale > 1) { fullscreenScale = 1; fullscreenTranslateX = 0; fullscreenTranslateY = 0; }
        else { fullscreenScale = 2.5; }
        fullscreenImage.style.transition = 'transform 0.3s ease';
        fullscreenImage.style.transform = `scale(${fullscreenScale}) translate(${fullscreenTranslateX}px, ${fullscreenTranslateY}px)`;
        e.preventDefault();
      }
      lastTap = now;
    }, { passive: true });

    fullscreenOverlay.addEventListener('wheel', function (e) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      fullscreenScale = Math.max(0.5, Math.min(5, fullscreenScale + delta));
      fullscreenImage.style.transition = 'transform 0.1s ease';
      fullscreenImage.style.transform = `scale(${fullscreenScale}) translate(${fullscreenTranslateX}px, ${fullscreenTranslateY}px)`;
    }, { passive: false });

    document.addEventListener('keydown', fullscreenKeyHandler);
  }

  function fullscreenKeyHandler(e) { if (e.key === 'Escape') closeFullscreen(); }

  function closeFullscreen() {
    if (fullscreenOverlay) {
      document.removeEventListener('keydown', fullscreenKeyHandler);
      fullscreenOverlay.style.opacity = '0';
      fullscreenOverlay.style.transition = 'opacity 0.2s ease';
      setTimeout(() => { if (fullscreenOverlay && fullscreenOverlay.parentNode) fullscreenOverlay.parentNode.removeChild(fullscreenOverlay); fullscreenOverlay = null; fullscreenImage = null; }, 200);
    }
    fullscreenScale = 1; fullscreenTranslateX = 0; fullscreenTranslateY = 0; fullscreenLastScale = 1; fullscreenIsSwiping = false;
  }

  // ============================================================
  // CREATE EXERCISE VISUAL ELEMENT
  // ============================================================
  function createExerciseVisual(exercise, options) {
    options = options || {};

    // Check if exercise has an image (null for free weights)
    const imageUrl = resolveImageUrl(exercise);
    const hasImage = imageUrl !== null;

    // Get equipment info
    const info = getEquipmentInfo(exercise);

    const container = document.createElement('div');
    container.className = 'm3dl-exercise-visual';

    if (hasImage) {
      // Has equipment/machine image — render image
      const imgContainer = document.createElement('div');
      imgContainer.className = 'exercise-visual-image-wrap';

      const mediaType = 'image';
      if (MEDIA_TYPE_HANDLERS[mediaType]) {
        MEDIA_TYPE_HANDLERS[mediaType].render(imageUrl, imgContainer, {
          alt: getExerciseName(exercise),
          aspectRatio: options.aspectRatio || '16/9',
          objectFit: options.objectFit || 'contain',
          borderRadius: options.borderRadius || '12px',
          clickable: options.clickable !== false,
        });
      }

      container.appendChild(imgContainer);

      // Attach click for fullscreen
      const img = container.querySelector('img');
      if (img && options.clickable !== false) {
        img.addEventListener('click', function () { openFullscreen(imageUrl, getExerciseName(exercise)); });
      }
    }

    // If equipment info exists (machine), render badges below
    if (info && hasImage) {
      const badgesContainer = document.createElement('div');
      badgesContainer.className = 'exercise-equipment-badges';
      badgesContainer.innerHTML = `
        <span class="equip-badge equip-name">${escapeHtml(info.name)}</span>
        <span class="equip-badge equip-type">${escapeHtml(info.type)}</span>
        <span class="equip-badge equip-muscle">${escapeHtml(info.muscle)}</span>
        <span class="equip-badge equip-difficulty">${escapeHtml(info.difficulty)}</span>
      `;
      container.appendChild(badgesContainer);
    }

    return container;
  }

  function escapeHtml(str) {
    if (!str) return '--';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function getExerciseName(exercise) {
    const ex = exercise.exercise || exercise;
    return ex.nameAr || ex.name || 'تمرين';
  }

  // ============================================================
  // PUBLIC API
  // ============================================================
  const m3dlVisual = {
    resolveImageUrl,
    hasExerciseImage,
    getEquipmentInfo,
    EQUIPMENT_IMAGE_MAP,
    MUSCLE_IMAGE_MAP,
    openFullscreen,
    closeFullscreen,
    createExerciseVisual,
    renderImage,
    isFreeWeight,
    clearCache: function () {
      imageCache.clear();
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith(CACHE_PREFIX)) localStorage.removeItem(key);
      }
    },
    registerMediaHandler: function (type, handler) { MEDIA_TYPE_HANDLERS[type] = handler; },
  };

  global.m3dlVisual = m3dlVisual;

  // Inject keyframe animations
  if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = `
      @keyframes m3dlSkeletonShimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
      @keyframes m3dlFadeIn { from { opacity: 0; } to { opacity: 1; } }
      .exercise-equipment-badges { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
      .equip-badge { font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 999px; background: var(--panel-soft, #f1f5f9); color: var(--text, #0f172a); border: 1px solid var(--border, #e2e8f0); }
      .equip-badge.equip-type { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
      .equip-badge.equip-muscle { background: #f0fdf4; color: #16a34a; border-color: #bbf7d0; }
      .equip-badge.equip-difficulty { background: #fffbeb; color: #d97706; border-color: #fde68a; }
    `;
    document.head.appendChild(style);

    // Preload common machine images
    preloadImages();
  }

})(window);