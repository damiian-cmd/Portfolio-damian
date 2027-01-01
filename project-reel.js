const reel = document.querySelector(".project-reel");
const svgNamespace = "http://www.w3.org/2000/svg";

const field = `
  uniform float uHalfW;
  const float PI = 3.141592653589793;

  vec3 ribbonField(float x) {
    float q = x / uHalfW * 1.15 - 0.2;
    float g = exp(-q * q);
    float wave = sin(PI * q);
    float slope = (PI * cos(PI * q) - 2.0 * q * wave) * g;
    float s = clamp(x / uHalfW, -1.0, 1.0);
    float bank = -0.16 * slope / PI;
    float depth = -uHalfW * 0.2 * wave * g - 0.12 * uHalfW * s * (1.5 - 0.5 * s * s);
    return vec3(bank, depth, slope);
  }
`;

const vertexShader = `
  ${field}
  uniform vec2 uSize;
  uniform float uCenter;
  varying vec2 vFlat;
  varying vec2 vUv;

  void main() {
    vec2 point = position.xy * uSize;
    point.x += uCenter;
    vec3 bend = ribbonField(point.x);
    vec3 curved = vec3(point.x, point.y * cos(bend.x), point.y * sin(bend.x) + bend.y);
    vFlat = point;
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(curved, 1.0);
  }
`;

const fragmentShader = `
  ${field}
  uniform vec2 uSize;
  uniform vec2 uCoverScale;
  uniform float uRadius;
  uniform float uCameraZ;
  uniform sampler2D uCover;
  varying vec2 vFlat;
  varying vec2 vUv;

  void main() {
    vec2 inset = abs((vUv - 0.5) * uSize) - uSize * 0.5 + uRadius;
    float distanceToEdge = length(max(inset, 0.0)) + min(max(inset.x, inset.y), 0.0) - uRadius;
    float feather = max(fwidth(distanceToEdge), 0.0001);
    float alpha = 1.0 - smoothstep(-feather * 0.5, feather * 0.5, distanceToEdge);
    if (alpha < 0.01) discard;

    vec3 bend = ribbonField(vFlat.x);
    float q = vFlat.x / uHalfW * 1.15 - 0.2;
    float dq = 1.15 / uHalfW;
    float curvature = exp(-q * q) * ((4.0 * q * q - PI * PI - 2.0) * sin(PI * q) - 4.0 * q * PI * cos(PI * q));
    float bankSlope = -0.16 * curvature * dq / PI;
    float s = clamp(vFlat.x / uHalfW, -1.0, 1.0);
    float depthSlope = -uHalfW * 0.2 * bend.z * dq - 0.18 * (1.0 - s * s);
    vec3 normal = normalize(vec3(
      -vFlat.y * bankSlope - depthSlope * cos(bend.x), -sin(bend.x), cos(bend.x)
    ));
    vec3 point = vec3(vFlat.x, vFlat.y * cos(bend.x), vFlat.y * sin(bend.x) + bend.y);
    vec3 light = normalize(vec3(-0.4, 0.5, 1.0));
    vec3 view = normalize(vec3(0.0, 0.0, uCameraZ) - point);
    float diffuse = max(dot(normal, light), 0.0) * 0.12;
    float gloss = pow(max(dot(normal, normalize(light + view)), 0.0), 48.0) * 0.35;
    float shadow = clamp(-bend.y / (uHalfW * 0.36), 0.0, 1.0) * 0.8;
    vec3 color = texture2D(uCover, (vUv - 0.5) * uCoverScale + 0.5).rgb;
    color = mix(color, vec3(0.059), shadow) * (0.88 + diffuse) + gloss;
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

function wrap(value, length) {
  return ((value + length / 2) % length + length) % length - length / 2;
}

// Match the shader's world-space surface for native pointer hit regions.
function bendPoint(x, y, halfW) {
  const q = x / halfW * 1.15 - 0.2;
  const g = Math.exp(-q * q);
  const wave = Math.sin(Math.PI * q);
  const slope = (Math.PI * Math.cos(Math.PI * q) - 2 * q * wave) * g;
  const bank = -0.16 * slope / Math.PI;
  const s = Math.max(-1, Math.min(1, x / halfW));
  const depth = -halfW * 0.2 * wave * g - 0.12 * halfW * s * (1.5 - 0.5 * s * s);
  return [x, y * Math.cos(bank), y * Math.sin(bank) + depth];
}

function roundedPerimeter(width, height, radius) {
  const corners = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
  const point = (corner, t) => {
    const angle = (corner - 1 + t) * Math.PI / 2;
    const [x, y] = corners[corner];
    return [
      x * (width / 2 - radius) + radius * Math.cos(angle),
      y * (height / 2 - radius) + radius * Math.sin(angle),
    ];
  };
  const samples = [];
  corners.forEach((_, corner) => {
    for (let i = 0; i <= 5; i++) samples.push(point(corner, i / 5));
    const [x1, y1] = point(corner, 1);
    const [x2, y2] = point((corner + 1) % 4, 0);
    if (Math.abs(x2 - x1) < radius) return;
    for (let i = 1; i < 18; i++) samples.push([x1 + (x2 - x1) * i / 18, y1 + (y2 - y1) * i / 18]);
  });
  return samples;
}

async function mountRibbon(section) {
  const fallback = section.querySelector(".project-reel__fallback");
  const interactive = section.querySelector(".project-reel__interactive");
  const canvas = interactive.querySelector("canvas");
  const status = interactive.querySelector("[data-reel-status]");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const projects = Array.from(fallback.querySelectorAll("[data-project-name]"), (link) => ({
    name: link.dataset.projectName,
    image: link.querySelector("img"),
    destination: link.href,
  }));
  if (projects.length < 2) return;

  let THREE;
  let renderer;
  try {
    [THREE] = await Promise.all([
      import("./three.module.min.js"),
      document.fonts.ready,
      ...projects.map(({ image }) => image.decode()),
    ]);
    if (!section.isConnected) return;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
  } catch {
    return;
  }

  const aspectAngle = 53.4;
  const cameraZ = 41.18;
  const camera = new THREE.PerspectiveCamera(aspectAngle, 1, 0.1, 2000);
  camera.position.z = cameraZ;
  camera.updateMatrixWorld();
  const halfH = Math.tan(THREE.MathUtils.degToRad(aspectAngle / 2)) * cameraZ;
  const scene = new THREE.Scene();
  const geometry = new THREE.PlaneGeometry(1, 1, 64, 40);
  const temporaryPoint = new THREE.Vector3();
  const focusSvg = document.createElementNS(svgNamespace, "svg");
  focusSvg.setAttribute("class", "project-reel__focus");
  focusSvg.setAttribute("aria-hidden", "true");
  const definitions = document.createElementNS(svgNamespace, "defs");
  const focusOutline = document.createElementNS(svgNamespace, "polygon");
  focusSvg.append(definitions, focusOutline);
  interactive.append(focusSvg);

  projects.forEach((project, index) => {
    project.texture = new THREE.Texture(project.image);
    project.texture.colorSpace = THREE.SRGBColorSpace;
    project.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    project.texture.needsUpdate = true;
    project.aspect = project.image.naturalWidth / project.image.naturalHeight;
    project.copies = [];

    project.clip = document.createElementNS(svgNamespace, "clipPath");
    project.clip.id = `${section.id}-ribbon-card-${index}`;
    definitions.append(project.clip);

    project.button = document.createElement("button");
    project.button.type = "button";
    project.button.className = "project-reel__hit";
    project.button.style.clipPath = `url(#${project.clip.id})`;
    project.button.setAttribute("aria-label", project.name);
    project.button.setAttribute("aria-describedby", "project-reel-keys");
    project.button.tabIndex = index === 0 ? 0 : -1;
    interactive.insertBefore(project.button, focusSvg);
  });

  const controller = new AbortController();
  const listeners = { signal: controller.signal };
  let width = 0;
  let height = 0;
  let halfW = 0;
  let unitsPerPixel = 0;
  let length = 0;
  let current = 0;
  let target = 0;
  let selected = -1;
  let frame = null;
  let previousTime = null;
  let inView = false;
  let pageActive = true;
  let pointer = null;
  let touchSettling = false;
  let suppressPointerClick = false;

  function createCopy(project) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uHalfW: { value: halfW },
        uSize: { value: new THREE.Vector2() },
        uCenter: { value: 0 },
        uCoverScale: { value: new THREE.Vector2() },
        uRadius: { value: 0 },
        uCameraZ: { value: cameraZ },
        uCover: { value: project.texture },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      extensions: { derivatives: true },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const hit = document.createElementNS(svgNamespace, "polygon");
    project.clip.append(hit);
    scene.add(mesh);
    return { mesh, hit };
  }

  function removeCopy({ mesh, hit }) {
    scene.remove(mesh);
    mesh.material.dispose();
    hit.remove();
  }

  function resize() {
    width = interactive.clientWidth;
    height = interactive.clientHeight;
    if (!width || !height) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    halfW = halfH * camera.aspect;
    unitsPerPixel = 2 * halfH / height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(width, height, false);
    focusSvg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const oldLength = length;
    const cardHeight = 2 * halfH * 0.52;
    const gap = 20 * unitsPerPixel;
    length = 0;
    for (const project of projects) {
      project.width = Math.min(cardHeight * project.aspect, 2 * halfW * 0.88);
      project.height = cardHeight;
      project.center = length + project.width / 2;
      length += project.width + gap;
    }
    for (const project of projects) project.center -= projects[0].width / 2;

    if (oldLength) {
      current *= length / oldLength;
      target *= length / oldLength;
    }
    for (const project of projects) {
      const radius = Math.min(20 * unitsPerPixel, project.width * 0.2, project.height * 0.2);
      const cardAspect = project.width / project.height;
      project.perimeter = roundedPerimeter(project.width, project.height, radius);
      const copiesPerSide = Math.ceil((halfW * 1.2 + project.width / 2) / length);
      const copyCount = 2 * copiesPerSide + 1;
      while (project.copies.length < copyCount) project.copies.push(createCopy(project));
      while (project.copies.length > copyCount) removeCopy(project.copies.pop());
      for (const { mesh } of project.copies) {
        const uniforms = mesh.material.uniforms;
        uniforms.uHalfW.value = halfW;
        uniforms.uSize.value.set(project.width, project.height);
        uniforms.uRadius.value = radius;
        uniforms.uCoverScale.value.set(
          Math.min(1, cardAspect / project.aspect),
          Math.min(1, project.aspect / cardAspect),
        );
      }
    }
    requestDraw();
  }

  function projectPoint(x, y) {
    temporaryPoint.set(...bendPoint(x, y, halfW)).project(camera);
    return [
      (temporaryPoint.x + 1) * width / 2,
      (1 - temporaryPoint.y) * height / 2,
    ];
  }

  function closestIndex(phase) {
    return projects.reduce((best, project, index) =>
      Math.abs(wrap(project.center - phase, length)) < Math.abs(wrap(projects[best].center - phase, length))
        ? index : best, 0);
  }

  function draw() {
    let keyboardOutline = "";
    for (const project of projects) {
      const offset = wrap(project.center - current, length);
      const middle = Math.floor(project.copies.length / 2);
      const hasKeyboardFocus = project.button.matches(":focus-visible");
      for (const [index, copy] of project.copies.entries()) {
        copy.center = offset + (index - middle) * length;
        copy.points = "";
        if (Math.abs(copy.center) <= halfW * 1.2 + project.width / 2) {
          const edge = project.perimeter.map(([x, y]) => projectPoint(copy.center + x, y));
          if (edge.some(([x]) => x >= 0) && edge.some(([x]) => x <= width)) {
            copy.screenX = projectPoint(copy.center, 0)[0];
            copy.points = edge.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
          }
        }

        copy.hit.setAttribute("points", copy.points);
        copy.mesh.visible = Boolean(copy.points);
        copy.mesh.material.uniforms.uCenter.value = copy.center;
        if (hasKeyboardFocus && index === middle) keyboardOutline = copy.points;
      }
    }
    focusOutline.setAttribute("points", keyboardOutline);

    const index = closestIndex(current);
    if (index !== selected) {
      projects.forEach(({ button }, i) => {
        button.tabIndex = i === index ? 0 : -1;
        if (i === index) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      });
      selected = index;
      status.textContent = projects[index].name;
    }
    renderer.render(scene, camera);
  }

  function canDraw() {
    return width && height && inView && pageActive && !document.hidden;
  }

  function requestDraw() {
    if (canDraw() && frame === null) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = null;
    if (!canDraw()) return;
    const dt = previousTime === null ? 0 : Math.min(0.05, (now - previousTime) / 1000);
    const difference = target - current;
    if (motion.matches || (pointer?.touch && pointer.dragging) || Math.abs(difference) < unitsPerPixel * 0.04) {
      current = target;
    } else {
      current += difference * (1 - Math.exp(-(touchSettling ? 14 : 7) * dt));
    }
    if (current === target) touchSettling = false;
    draw();
    previousTime = current === target ? null : now;
    if (previousTime !== null) requestDraw();
  }

  function suspend() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    previousTime = null;
  }

  function activateProject(index, screenX) {
    const project = projects[index];
    const clicked = screenX === undefined ? null : project.copies.filter(({ points }) => points).reduce((nearest, copy) =>
      !nearest || Math.abs(copy.screenX - screenX) < Math.abs(nearest.screenX - screenX) ? copy : nearest, null);
    let distance = wrap(project.center - current, length);
    const tolerance = 12 * unitsPerPixel;
    const clickedDistance = clicked?.center ?? distance;
    if (Math.abs(clickedDistance) <= tolerance && Math.abs(target - current) <= tolerance) {
      window.open(project.destination, "_blank", "noopener,noreferrer");
      return;
    }

    if (clicked && Math.abs(distance) <= tolerance && Math.abs(clickedDistance) > tolerance) {
      // A repeated edge copy still needs its own trip to the center.
      distance = clickedDistance;
    } else if (clicked && Math.abs(Math.abs(distance) - length / 2) < unitsPerPixel) {
      distance = Math.sign(clickedDistance) * Math.abs(distance);
    }
    target = current + distance;
    requestDraw();
  }

  function settleTouch(gesture, event, completed) {
    touchSettling = true;
    if (!completed) {
      target = current + wrap(projects[closestIndex(current)].center - current, length);
      return;
    }

    const displacement = gesture.x - event.clientX;
    const threshold = Math.min(64, Math.max(28, width * 0.12));
    const flick = event.timeStamp - gesture.startedAt < 420 && Math.abs(displacement) >= 20;
    target = gesture.startCenter;
    if (!flick && Math.abs(displacement) < threshold) return;

    const step = Math.sign(displacement);
    const next = (gesture.startIndex + step + projects.length) % projects.length;
    const delta = projects[next].center - projects[gesture.startIndex].center;
    // A swipe advances one project in its own direction, including at the seam.
    target += step * ((step * delta + length) % length);
  }

  function endPointer(event, completed) {
    if (pointer?.id !== event.pointerId) return;
    const gesture = pointer;
    const { dragging, delta, time } = gesture;
    pointer = null;
    interactive.removeAttribute("data-dragging");
    if (interactive.hasPointerCapture(event.pointerId)) interactive.releasePointerCapture(event.pointerId);
    if (!dragging) return;
    suppressPointerClick = true;
    if (gesture.touch) {
      settleTouch(gesture, event, completed);
      requestDraw();
    } else if (completed && !motion.matches && event.timeStamp - time < 100) {
      target += delta * unitsPerPixel * 6;
      requestDraw();
    }
  }

  interactive.addEventListener("wheel", (event) => {
    if (event.ctrlKey || !event.cancelable || !unitsPerPixel) return;
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = horizontal ? event.deltaX : event.deltaY;
    if (!delta) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? (horizontal ? width : height) : 1;
    event.preventDefault();
    target += delta * unit * 0.8 * unitsPerPixel;
    requestDraw();
  }, { ...listeners, passive: false });

  interactive.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || !length) return;
    suppressPointerClick = false;
    touchSettling = false;
    const touch = event.pointerType === "touch";
    pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      target: touch ? current : target,
      startedAt: event.timeStamp,
      touch,
      dragging: false,
      previous: 0,
    };
  }, listeners);
  interactive.addEventListener("pointermove", (event) => {
    if (pointer?.id !== event.pointerId) return;
    const dx = pointer.x - event.clientX;
    const dy = pointer.y - event.clientY;
    if (!pointer.dragging) {
      if (Math.hypot(dx, dy) < (pointer.touch ? 8 : 6)) return;
      if (pointer.touch && Math.abs(dy) > Math.abs(dx)) {
        pointer = null;
        suppressPointerClick = true;
        return;
      }
      pointer.dragging = true;
      pointer.horizontal = pointer.touch || Math.abs(dx) >= Math.abs(dy);
      if (pointer.touch) {
        pointer.target = current;
        pointer.startIndex = closestIndex(current);
        pointer.startCenter = current + wrap(projects[pointer.startIndex].center - current, length);
      }
      interactive.setPointerCapture(event.pointerId);
      interactive.setAttribute("data-dragging", "");
    }
    const displacement = pointer.horizontal ? dx : dy;
    target = pointer.target + displacement * unitsPerPixel;
    pointer.delta = displacement - pointer.previous;
    pointer.previous = displacement;
    pointer.time = event.timeStamp;
    requestDraw();
  }, listeners);
  interactive.addEventListener("pointerup", (event) => endPointer(event, true), listeners);
  interactive.addEventListener("pointercancel", (event) => endPointer(event, false), listeners);
  interactive.addEventListener("lostpointercapture", (event) => {
    // Touch initially captures on the card. Its loss during transfer isn't a cancellation.
    if (event.target === interactive) endPointer(event, false);
  }, listeners);
  interactive.addEventListener("pointerleave", (event) => {
    if (!pointer?.dragging) endPointer(event, false);
  }, listeners);
  interactive.addEventListener("click", (event) => {
    if (event.detail > 0 && suppressPointerClick) {
      event.stopImmediatePropagation();
      suppressPointerClick = false;
    }
  }, { ...listeners, capture: true });

  projects.forEach(({ button }, index) => {
    button.addEventListener("click", (event) => {
      const screenX = event.detail ? event.clientX - interactive.getBoundingClientRect().left : undefined;
      activateProject(index, screenX);
    }, listeners);
    button.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step && event.key !== "Home") return;
      event.preventDefault();
      const destination = step ? (index + step + projects.length) % projects.length : 0;
      // At half a turn, the chosen arrow sets the direction around the ribbon.
      let distance = wrap(projects[destination].center - target, length);
      if (step && Math.abs(Math.abs(distance) - length / 2) < unitsPerPixel) {
        distance = step * Math.abs(distance);
      }
      target += distance;
      projects[destination].button.focus({ preventScroll: true });
      requestDraw();
    }, listeners);
  });

  interactive.addEventListener("focusin", requestDraw, listeners);
  interactive.addEventListener("focusout", requestDraw, listeners);
  motion.addEventListener("change", requestDraw, listeners);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspend();
    else requestDraw();
  }, listeners);

  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) requestDraw();
    else suspend();
  });
  const sizing = new ResizeObserver(resize);
  const removal = new MutationObserver(() => {
    if (!section.isConnected) destroy();
  });

  function destroy() {
    controller.abort();
    suspend();
    visibility.disconnect();
    sizing.disconnect();
    removal.disconnect();
    projects.forEach((project) => {
      project.copies.forEach(removeCopy);
      project.button.remove();
      project.texture.dispose();
    });
    focusSvg.remove();
    geometry.dispose();
    renderer.dispose();
  }

  canvas.addEventListener("webglcontextlost", () => {
    destroy();
    interactive.hidden = true;
    fallback.hidden = false;
    delete section.dataset.mode;
  }, listeners);
  window.addEventListener("pagehide", (event) => {
    pageActive = false;
    if (event.persisted) suspend();
    else destroy();
  }, listeners);
  window.addEventListener("pageshow", () => {
    pageActive = true;
    requestDraw();
  }, listeners);

  fallback.hidden = true;
  interactive.hidden = false;
  section.dataset.mode = "3d";
  resize();
  visibility.observe(interactive);
  sizing.observe(interactive);
  removal.observe(document.body, { childList: true, subtree: true });
}

if (reel) mountRibbon(reel);
