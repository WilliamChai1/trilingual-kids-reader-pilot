/**
 * TigaTales™ Declarative STEM SVG Motion Overlay Engine
 * -----------------------------------------------------
 * Renders lightweight (~3-5 KB/page), 60 fps, scientifically accurate vector
 * motion layers directly over 4:3 watercolour `.webp` illustrations.
 *
 * Alignment contract:
 * - Root <svg> uses the exact artwork viewBox (default "0 0 1024 768") and
 *   `preserveAspectRatio="xMidYMid meet"` so overlays align pixel-for-pixel
 *   with `.protected-media img` (`object-fit: contain`) on every viewport.
 * - All layer groups sit inside a viewBox `<clipPath>` so no particle ever
 *   leaks into letterbox bars on non-4:3 screens.
 *
 * Safari & Android Chrome SMIL compatibility:
 * - Sets `path` directly on `<animateMotion>` (never `<mpath href>`).
 * - Uses negative `begin` offsets so streams start populated on page open.
 */
(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  let uidCounter = 0;

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null) continue;
      node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function parseViewBox(vb) {
    const parts = String(vb || '0 0 1024 768')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      return { x: parts[0], y: parts[1], w: parts[2], h: parts[3], raw: parts.join(' ') };
    }
    return { x: 0, y: 0, w: 1024, h: 768, raw: '0 0 1024 768' };
  }

  function buildDefs(svg, uid, vb) {
    const defs = el('defs', {}, svg);

    // Clip all animations cleanly to the artwork frame
    const clip = el('clipPath', { id: `${uid}_clip` }, defs);
    el('rect', { x: vb.x, y: vb.y, width: vb.w, height: vb.h }, clip);

    // Glossy watercolour-friendly water droplet gradient
    const dropGrad = el(
      'radialGradient',
      { id: `${uid}_dropGrad`, cx: '58%', cy: '34%', r: '68%' },
      defs
    );
    el('stop', { offset: '0%', 'stop-color': '#E8FAFF', 'stop-opacity': '0.98' }, dropGrad);
    el('stop', { offset: '42%', 'stop-color': '#5CC8FF', 'stop-opacity': '0.94' }, dropGrad);
    el('stop', { offset: '100%', 'stop-color': '#1E88E5', 'stop-opacity': '0.92' }, dropGrad);

    // Golden dissolved nutrient gradient
    const nutGrad = el(
      'radialGradient',
      { id: `${uid}_nutGrad`, cx: '40%', cy: '35%', r: '65%' },
      defs
    );
    el('stop', { offset: '0%', 'stop-color': '#FFF8D6', 'stop-opacity': '1' }, nutGrad);
    el('stop', { offset: '50%', 'stop-color': '#FFD54F', 'stop-opacity': '0.96' }, nutGrad);
    el('stop', { offset: '100%', 'stop-color': '#F59E0B', 'stop-opacity': '0.92' }, nutGrad);

    // Photosynthesis warm golden energy glow
    const glowGrad = el(
      'radialGradient',
      { id: `${uid}_glowGrad`, cx: '50%', cy: '50%', r: '50%' },
      defs
    );
    el('stop', { offset: '0%', 'stop-color': '#FFF9C4', 'stop-opacity': '0.88' }, glowGrad);
    el('stop', { offset: '48%', 'stop-color': '#FFE066', 'stop-opacity': '0.46' }, glowGrad);
    el('stop', { offset: '100%', 'stop-color': '#FFE066', 'stop-opacity': '0' }, glowGrad);

    // Soft diagonal sunbeam gradient (top-right -> lower-left)
    const beamGrad = el(
      'linearGradient',
      { id: `${uid}_beamGrad`, x1: '100%', y1: '0%', x2: '0%', y2: '100%' },
      defs
    );
    el('stop', { offset: '0%', 'stop-color': '#FFF4B8', 'stop-opacity': '0.92' }, beamGrad);
    el('stop', { offset: '55%', 'stop-color': '#FFE78A', 'stop-opacity': '0.42' }, beamGrad);
    el('stop', { offset: '100%', 'stop-color': '#FFE78A', 'stop-opacity': '0' }, beamGrad);

    // Subtle soft glow filter (used sparingly on key highlights only for 60 fps mobile perf)
    const glowFilter = el(
      'filter',
      { id: `${uid}_softGlow`, x: '-35%', y: '-35%', width: '170%', height: '170%' },
      defs
    );
    el('feGaussianBlur', { stdDeviation: '2.2', result: 'blur' }, glowFilter);
    const merge = el('feMerge', {}, glowFilter);
    el('feMergeNode', { in: 'blur' }, merge);
    el('feMergeNode', { in: 'SourceGraphic' }, merge);
  }

  function createParticleShape(parent, shape, uid, colorOverride) {
    if (shape === 'droplet') {
      // Teardrop oriented along +x (tail -9,0 -> rounded glossy head +7,0)
      el(
        'path',
        {
          d: 'M -9 0 Q -2 -5.4 3.4 -4.6 A 4.8 4.8 0 0 1 3.4 4.6 Q -2 5.4 -9 0 Z',
          fill: colorOverride || `url(#${uid}_dropGrad)`,
          stroke: '#1565C0',
          'stroke-width': '0.8',
          'stroke-linejoin': 'round',
        },
        parent
      );
      el(
        'ellipse',
        {
          cx: '2.4',
          cy: '-1.8',
          rx: '2.1',
          ry: '1.05',
          fill: '#FFFFFF',
          opacity: '0.82',
        },
        parent
      );
      return;
    }

    if (shape === 'nutrient') {
      el(
        'circle',
        { cx: '0', cy: '0', r: '5.4', fill: '#FDE68A', opacity: '0.38' },
        parent
      );
      el(
        'circle',
        {
          cx: '0',
          cy: '0',
          r: '3.0',
          fill: colorOverride || `url(#${uid}_nutGrad)`,
          stroke: '#D97706',
          'stroke-width': '0.75',
        },
        parent
      );
      el('circle', { cx: '-0.9', cy: '-0.9', r: '0.9', fill: '#FFFDF0', opacity: '0.9' }, parent);
      return;
    }

    if (shape === 'sparkle') {
      el(
        'path',
        {
          d: 'M 0 -7 L 1.7 -1.7 L 7 0 L 1.7 1.7 L 0 7 L -1.7 1.7 L -7 0 L -1.7 -1.7 Z',
          fill: colorOverride || '#FFFDF0',
          stroke: 'rgba(255, 255, 255, 0.5)',
          'stroke-width': '0.4',
        },
        parent
      );
      return;
    }

    // Default: 'dot'
    el(
      'circle',
      { cx: '0', cy: '0', r: '4.6', fill: colorOverride || '#E0F7FF', opacity: '0.34' },
      parent
    );
    el('circle', { cx: '0', cy: '0', r: '2.5', fill: colorOverride || '#FFFFFF' }, parent);
  }

  function renderFlowLayer(container, layer, uid) {
    const pathD = layer.path;
    if (!pathD) return;

    const g = el('g', { class: 'stem-layer-flow' }, container);

    // Optional soft luminous dashed trail underlay to make scientific pathways clear
    if (layer.trail && typeof layer.trail === 'object') {
      const tr = layer.trail;
      const dash = tr.dasharray || '10 14';
      const trailPath = el(
        'path',
        {
          d: pathD,
          fill: 'none',
          stroke: tr.color || '#9CE4FF',
          'stroke-width': tr.width || 3.2,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'stroke-dasharray': dash,
          opacity: tr.opacity !== undefined ? tr.opacity : 0.45,
        },
        g
      );
      const dashNums = String(dash)
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter(Number.isFinite);
      const dashCycle = dashNums.reduce((sum, n) => sum + n, 0) || 24;
      const speedDur = Number(tr.speed) > 0 ? Number(tr.speed) : 1.6;
      el(
        'animate',
        {
          attributeName: 'stroke-dashoffset',
          from: String(dashCycle),
          to: '0',
          dur: `${speedDur}s`,
          repeatCount: 'indefinite',
        },
        trailPath
      );
    }

    const shape = layer.shape || 'droplet';
    const count = Math.max(1, Math.min(20, Number(layer.count) || 4));
    const dur = Math.max(0.8, Number(layer.dur) || 3.8);
    const scale = Number(layer.scale) > 0 ? Number(layer.scale) : 1;
    const maxOpacity = layer.opacity !== undefined ? Number(layer.opacity) : 0.92;
    const rotate = layer.rotate !== undefined ? layer.rotate : shape === 'droplet' ? 'auto' : '0';
    const baseDelay = Number(layer.delay) || 0;

    for (let i = 0; i < count; i++) {
      const offset = (i / count) * dur + baseDelay;
      const begin = `${(-offset).toFixed(2)}s`;

      const mover = el('g', { opacity: '0' }, g);
      const scaler =
        scale !== 1 ? el('g', { transform: `scale(${scale})` }, mover) : mover;
      createParticleShape(scaler, shape, uid, layer.color);

      el(
        'animateMotion',
        {
          path: pathD,
          dur: `${dur}s`,
          begin,
          rotate,
          repeatCount: 'indefinite',
          calcMode: 'linear',
        },
        mover
      );
      el(
        'animate',
        {
          attributeName: 'opacity',
          values: `0;${maxOpacity};${maxOpacity};0`,
          keyTimes: '0;0.12;0.84;1',
          dur: `${dur}s`,
          begin,
          repeatCount: 'indefinite',
        },
        mover
      );
    }
  }

  function renderAbsorbLayer(container, layer, uid) {
    const pts = Array.isArray(layer.points) ? layer.points : [];
    if (!pts.length) return;

    const g = el('g', { class: 'stem-layer-absorb' }, container);
    const color = layer.color || '#7CD9FF';
    const maxR = Number(layer.radius) > 0 ? Number(layer.radius) : 26;
    const dur = Math.max(1.2, Number(layer.dur) || 2.8);

    pts.forEach((pt, idx) => {
      const x = Number(pt[0]);
      const y = Number(pt[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const delay = Number.isFinite(Number(pt[2])) ? Number(pt[2]) : idx * 0.45;

      // Two concentric inward-soaking rings + soft glowing contact bead
      for (let ring = 0; ring < 2; ring++) {
        const begin = `${(-(delay + ring * (dur / 2))).toFixed(2)}s`;
        const c = el(
          'circle',
          {
            cx: x,
            cy: y,
            r: String(maxR),
            fill: 'none',
            stroke: color,
            'stroke-width': ring === 0 ? '2.2' : '1.4',
            opacity: '0',
          },
          g
        );
        el(
          'animate',
          {
            attributeName: 'r',
            values: `${maxR};${Math.max(4, Math.round(maxR * 0.22))}`,
            dur: `${dur}s`,
            begin,
            repeatCount: 'indefinite',
          },
          c
        );
        el(
          'animate',
          {
            attributeName: 'opacity',
            values: '0;0.78;0.42;0',
            keyTimes: '0;0.2;0.75;1',
            dur: `${dur}s`,
            begin,
            repeatCount: 'indefinite',
          },
          c
        );
      }

      const bead = el(
        'circle',
        {
          cx: x,
          cy: y,
          r: '4.5',
          fill: `url(#${uid}_dropGrad)`,
          stroke: '#E8FAFF',
          'stroke-width': '0.9',
          opacity: '0.85',
        },
        g
      );
      el(
        'animate',
        {
          attributeName: 'r',
          values: '3.2;5.6;3.2',
          dur: `${dur}s`,
          begin: `${(-delay).toFixed(2)}s`,
          repeatCount: 'indefinite',
        },
        bead
      );
      el(
        'animate',
        {
          attributeName: 'opacity',
          values: '0.45;0.95;0.45',
          dur: `${dur}s`,
          begin: `${(-delay).toFixed(2)}s`,
          repeatCount: 'indefinite',
        },
        bead
      );
    });
  }

  function renderStreamlineLayer(container, layer, uid) {
    const paths = Array.isArray(layer.paths)
      ? layer.paths
      : layer.path
      ? [layer.path]
      : [];
    if (!paths.length) return;

    const g = el(
      'g',
      {
        class: 'stem-layer-streamline',
        filter: layer.softGlow !== false ? `url(#${uid}_softGlow)` : undefined,
      },
      container
    );

    const color = layer.color || '#E8F9FF';
    const width = Number(layer.width) > 0 ? Number(layer.width) : 3.4;
    const opacity = layer.opacity !== undefined ? Number(layer.opacity) : 0.72;
    const dash = Number(layer.dash) > 0 ? Number(layer.dash) : 64;
    const gap = Number(layer.gap) > 0 ? Number(layer.gap) : 130;
    const dur = Math.max(1.5, Number(layer.dur) || 4.8);
    const totalCycle = dash + gap;

    paths.forEach((p, idx) => {
      const d = typeof p === 'string' ? p : p && p.d;
      if (!d) return;
      const pDur = typeof p === 'object' && Number(p.dur) > 0 ? Number(p.dur) : dur;
      const pWidth = typeof p === 'object' && Number(p.width) > 0 ? Number(p.width) : width;
      const pOp =
        typeof p === 'object' && p.opacity !== undefined ? Number(p.opacity) : opacity;
      const pColor = typeof p === 'object' && p.color ? p.color : color;
      const pDash = typeof p === 'object' && Number(p.dash) > 0 ? Number(p.dash) : dash;
      const pGap = typeof p === 'object' && Number(p.gap) > 0 ? Number(p.gap) : gap;
      const cycle = pDash + pGap || totalCycle;
      const delay =
        typeof p === 'object' && Number.isFinite(Number(p.delay))
          ? Number(p.delay)
          : idx * 0.95;
      const begin = `${(-delay).toFixed(2)}s`;

      // Base ribbon underlay for silky continuous gas flow
      const baseRibbon = el(
        'path',
        {
          d,
          fill: 'none',
          stroke: pColor,
          'stroke-width': String((pWidth * 1.45).toFixed(1)),
          'stroke-linecap': 'round',
          opacity: String((pOp * 0.22).toFixed(2)),
        },
        g
      );
      el(
        'animate',
        {
          attributeName: 'opacity',
          values: `${(pOp * 0.14).toFixed(2)};${(pOp * 0.34).toFixed(2)};${(pOp * 0.14).toFixed(2)}`,
          dur: `${(pDur * 1.15).toFixed(2)}s`,
          begin,
          repeatCount: 'indefinite',
        },
        baseRibbon
      );

      // Moving translucent breeze ribbon
      const ribbon = el(
        'path',
        {
          d,
          fill: 'none',
          stroke: pColor,
          'stroke-width': String(pWidth),
          'stroke-linecap': 'round',
          'stroke-dasharray': `${pDash} ${pGap}`,
          opacity: String(pOp),
        },
        g
      );
      el(
        'animate',
        {
          attributeName: 'stroke-dashoffset',
          from: String(cycle),
          to: '0',
          dur: `${pDur}s`,
          begin,
          repeatCount: 'indefinite',
        },
        ribbon
      );
      el(
        'animate',
        {
          attributeName: 'opacity',
          values: `${(pOp * 0.32).toFixed(2)};${pOp.toFixed(2)};${(pOp * 0.32).toFixed(2)}`,
          dur: `${pDur}s`,
          begin,
          repeatCount: 'indefinite',
        },
        ribbon
      );
    });
  }

  function renderSunbeamLayer(container, layer, uid) {
    const beams = Array.isArray(layer.beams) ? layer.beams : [];
    if (!beams.length) return;

    const g = el('g', { class: 'stem-layer-sunbeam' }, container);

    beams.forEach((b, idx) => {
      if (!b || !b.points) return;
      const peak = b.opacity !== undefined ? Number(b.opacity) : 0.32;
      const low = Number((peak * 0.28).toFixed(2));
      const dur = Math.max(1.8, Number(b.dur) || 4.6);
      const delay = Number.isFinite(Number(b.delay)) ? Number(b.delay) : idx * 1.15;

      const poly = el(
        'polygon',
        {
          points: b.points,
          fill: `url(#${uid}_beamGrad)`,
          opacity: String(low),
        },
        g
      );
      el(
        'animate',
        {
          attributeName: 'opacity',
          values: `${low};${peak.toFixed(2)};${low}`,
          dur: `${dur}s`,
          begin: `${(-delay).toFixed(2)}s`,
          repeatCount: 'indefinite',
        },
        poly
      );
    });
  }

  function renderGlowLayer(container, layer, uid) {
    const cx = Number(layer.cx);
    const cy = Number(layer.cy);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;

    const r = Number(layer.r) > 0 ? Number(layer.r) : 85;
    const dur = Math.max(1.6, Number(layer.dur) || 3.4);
    const g = el('g', { class: 'stem-layer-glow' }, container);

    const orb = el(
      'circle',
      {
        cx,
        cy,
        r: String(r),
        fill: `url(#${uid}_glowGrad)`,
        opacity: '0.45',
      },
      g
    );
    el(
      'animate',
      {
        attributeName: 'r',
        values: `${Math.round(r * 0.84)};${Math.round(r * 1.14)};${Math.round(r * 0.84)}`,
        dur: `${dur}s`,
        repeatCount: 'indefinite',
      },
      orb
    );
    el(
      'animate',
      {
        attributeName: 'opacity',
        values: '0.26;0.68;0.26',
        dur: `${dur}s`,
        repeatCount: 'indefinite',
      },
      orb
    );

    const sparkles = Array.isArray(layer.sparkles) ? layer.sparkles : [];
    sparkles.forEach((sp, idx) => {
      const sx = Number(sp[0]);
      const sy = Number(sp[1]);
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
      const sc = Number(sp[2]) > 0 ? Number(sp[2]) : 1;
      const delay = Number.isFinite(Number(sp[3])) ? Number(sp[3]) : idx * 0.52;
      const begin = `${(-delay).toFixed(2)}s`;

      const holder = el(
        'g',
        { transform: `translate(${sx} ${sy})`, filter: `url(#${uid}_softGlow)` },
        g
      );
      const star = el('g', { transform: `scale(${sc})`, opacity: '0.2' }, holder);
      createParticleShape(star, 'sparkle', uid, layer.color || '#FFF9C4');

      el(
        'animate',
        {
          attributeName: 'opacity',
          values: '0.12;0.98;0.12',
          dur: `${(dur * 0.78).toFixed(2)}s`,
          begin,
          repeatCount: 'indefinite',
        },
        star
      );
      el(
        'animateTransform',
        {
          attributeName: 'transform',
          type: 'scale',
          values: `${(sc * 0.45).toFixed(2)};${(sc * 1.18).toFixed(2)};${(sc * 0.45).toFixed(2)}`,
          dur: `${(dur * 0.78).toFixed(2)}s`,
          begin,
          repeatCount: 'indefinite',
        },
        star
      );
    });
  }

  function renderFloatLayer(container, layer, uid) {
    const paths = Array.isArray(layer.paths)
      ? layer.paths
      : layer.path
      ? [layer.path]
      : [];
    if (!paths.length) return;

    const g = el('g', { class: 'stem-layer-float' }, container);
    const shape = layer.shape || 'sparkle';
    const count = Math.max(1, Math.min(18, Number(layer.count) || 4));
    const dur = Math.max(2.0, Number(layer.dur) || 5.2);
    const scale = Number(layer.scale) > 0 ? Number(layer.scale) : 0.85;
    const maxOpacity = layer.opacity !== undefined ? Number(layer.opacity) : 0.9;
    const color = layer.color || '#F4FCFF';

    paths.forEach((pathD, pIdx) => {
      if (typeof pathD !== 'string' || !pathD) return;
      for (let i = 0; i < count; i++) {
        const delay = (i / count) * dur + pIdx * 0.7;
        const begin = `${(-delay).toFixed(2)}s`;
        const mover = el('g', { opacity: '0' }, g);
        const item = el(
          'g',
          { transform: `scale(${scale})` },
          mover
        );
        createParticleShape(item, shape, uid, color);

        el(
          'animateMotion',
          {
            path: pathD,
            dur: `${dur}s`,
            begin,
            rotate: '0',
            repeatCount: 'indefinite',
          },
          mover
        );
        el(
          'animate',
          {
            attributeName: 'opacity',
            values: `0;${maxOpacity};${(maxOpacity * 0.45).toFixed(2)};${maxOpacity};0`,
            keyTimes: '0;0.18;0.5;0.82;1',
            dur: `${dur}s`,
            begin,
            repeatCount: 'indefinite',
          },
          mover
        );
        el(
          'animateTransform',
          {
            attributeName: 'transform',
            type: 'scale',
            values: `${(scale * 0.55).toFixed(2)};${(scale * 1.15).toFixed(2)};${(scale * 0.65).toFixed(2)};${(scale * 1.05).toFixed(2)};${(scale * 0.5).toFixed(2)}`,
            dur: `${dur}s`,
            begin,
            repeatCount: 'indefinite',
          },
          item
        );
      }
    });
  }

  function buildOverlay(motionSpec) {
    if (!motionSpec || !Array.isArray(motionSpec.layers) || !motionSpec.layers.length) {
      return null;
    }

    const uid = `stemM_${++uidCounter}`;
    const vb = parseViewBox(motionSpec.viewBox);

    const svg = el('svg', {
      class: 'stem-motion-svg',
      viewBox: vb.raw,
      preserveAspectRatio: 'xMidYMid meet',
      'aria-hidden': 'true',
      focusable: 'false',
      'data-motion-paused': 'false',
    });

    buildDefs(svg, uid, vb);

    const stage = el('g', { 'clip-path': `url(#${uid}_clip)` }, svg);

    for (const layer of motionSpec.layers) {
      if (!layer || !layer.type) continue;
      switch (layer.type) {
        case 'flow':
          renderFlowLayer(stage, layer, uid);
          break;
        case 'absorb':
          renderAbsorbLayer(stage, layer, uid);
          break;
        case 'streamline':
          renderStreamlineLayer(stage, layer, uid);
          break;
        case 'sunbeam':
          renderSunbeamLayer(stage, layer, uid);
          break;
        case 'glow':
          renderGlowLayer(stage, layer, uid);
          break;
        case 'float':
          renderFloatLayer(stage, layer, uid);
          break;
        default:
          break;
      }
    }

    return svg;
  }

  function setPaused(svgEl, paused) {
    if (!svgEl) return false;
    const nextPaused = Boolean(paused);
    try {
      if (nextPaused && typeof svgEl.pauseAnimations === 'function') {
        svgEl.pauseAnimations();
      } else if (!nextPaused && typeof svgEl.unpauseAnimations === 'function') {
        svgEl.unpauseAnimations();
      }
    } catch (_) {
      // Safe fallback for older WebViews
    }
    svgEl.classList.toggle('is-motion-paused', nextPaused);
    svgEl.setAttribute('data-motion-paused', String(nextPaused));
    return nextPaused;
  }

  function isPaused(svgEl) {
    if (!svgEl) return false;
    try {
      if (typeof svgEl.animationsPaused === 'function') {
        return Boolean(svgEl.animationsPaused());
      }
    } catch (_) {
      // Fallback to data attribute
    }
    return svgEl.getAttribute('data-motion-paused') === 'true';
  }

  window.STEM_MOTION = Object.freeze({
    buildOverlay,
    setPaused,
    isPaused,
  });
})();
