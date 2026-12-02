import { strict as assert } from 'assert';
import {
  classifyDeviceProfile,
  createAdaptiveExperienceManager,
  detectDeviceCapabilities,
  inferGpuAcceleration,
  resolveEffectiveProfile,
  RuntimeHysteresisEvaluator,
  RuntimePerformanceMonitor,
  shouldReEvaluateOnViewportChange
} from '../index';

console.log('--- INICIO DE PRUEBAS: ADARA ADAPTIVE EXPERIENCE ENGINE (ETAPA 2.1) ---');

// =========================================================================
// 1. Detección con APIs no disponibles (SSR / Navegador restringido / iOS)
// =========================================================================
console.log('\n[Caso 1: Resiliencia ante APIs no disponibles y entorno sin DOM]');
const ssrCaps = detectDeviceCapabilities({
  hasWindow: false,
  hasDocument: false
});
assert.equal(ssrCaps.isDesktop, true, 'Sin DOM y con ancho fallback 1280px no falla');
assert.ok(ssrCaps.missingApis.includes('window'), 'Registra ausencia de window');
assert.ok(ssrCaps.missingApis.includes('document'), 'Registra ausencia de document');
assert.ok(ssrCaps.missingApis.includes('WebGLRenderingContext'), 'Registra ausencia de WebGL');

const iosSafariCaps = detectDeviceCapabilities({
  screenWidth: 390,
  screenHeight: 844,
  physicalScreenWidth: 390,
  physicalScreenHeight: 844,
  devicePixelRatio: 3,
  hasTouchInput: true,
  pointerPrecision: 'coarse',
  canHover: false,
  maxTouchPoints: 5,
  logicalCores: 6,
  estimatedMemoryGB: null, // Safari/iOS no expone deviceMemory
  saveDataEnabled: null,   // Safari/iOS no expone NetworkInformation
  connectionType: null,
  prefersReducedMotion: false,
  webglProbe: { level: 'webgl2', rendererHint: 'Apple GPU' }
});
assert.equal(iosSafariCaps.deviceType, 'mobile');
assert.equal(iosSafariCaps.isDesktop, false);
assert.ok(iosSafariCaps.missingApis.includes('deviceMemory'), 'Detecta falta de deviceMemory');
assert.ok(iosSafariCaps.missingApis.includes('NetworkInformation'), 'Detecta falta de NetworkInformation');
assert.equal(iosSafariCaps.gpuAcceleration, 'hardware');

const safariProfile = classifyDeviceProfile(iosSafariCaps);
assert.equal(
  safariProfile.id,
  'BALANCED',
  'Clasificación conservadora: sin deviceMemory asigna BALANCED en lugar de arriesgar ADVANCED'
);
console.log('✅ Resiliencia ante APIs ausentes y clasificación conservadora en Safari verificadas.');

// =========================================================================
// 2. Separación de escritorio (ventanas de 600px, 900px, 1440px e híbridos)
// =========================================================================
console.log('\n[Caso 2: Escritorio estrecho (600px, 900px), tablet 1400px y laptop táctil]');

// 2A. PC con ventana estrecha de 600px -> DEBE conservar desktopPassthrough = true
const narrowPc600 = detectDeviceCapabilities({
  screenWidth: 600,
  screenHeight: 800,
  pointerPrecision: 'fine',
  canHover: true,
  hasTouchInput: false,
  maxTouchPoints: 0,
  logicalCores: 4,
  estimatedMemoryGB: 8
});
assert.equal(narrowPc600.deviceType, 'desktop', 'PC ventana 600px sin táctil debe ser desktop');
assert.equal(narrowPc600.isDesktop, true);
const narrowPc600Profile = classifyDeviceProfile(narrowPc600);
assert.equal(narrowPc600Profile.desktopPassthrough, true, 'PC ventana 600px conserva desktopPassthrough = true');
assert.equal(narrowPc600Profile.id, 'ADVANCED');

// 2B. PC con ventana de 900px -> DEBE conservar desktopPassthrough = true
const narrowPc900 = detectDeviceCapabilities({
  screenWidth: 900,
  screenHeight: 900,
  pointerPrecision: 'fine',
  canHover: true,
  hasTouchInput: false,
  maxTouchPoints: 0,
  logicalCores: 8,
  estimatedMemoryGB: 16
});
assert.equal(narrowPc900.deviceType, 'desktop', 'PC ventana 900px sin táctil debe ser desktop');
assert.equal(classifyDeviceProfile(narrowPc900).desktopPassthrough, true);

// 2C. Tablet de 1400px con pantalla táctil -> DEBE identificarse como tablet (sin tope 1366px)
const tablet1400 = detectDeviceCapabilities({
  screenWidth: 1400,
  screenHeight: 900,
  physicalScreenWidth: 1400,
  physicalScreenHeight: 900,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  maxTouchPoints: 10,
  logicalCores: 8,
  estimatedMemoryGB: 8,
  connectionType: '4g',
  webglProbe: { level: 'webgl2', rendererHint: 'Adreno (TM) 740' }
});
assert.equal(tablet1400.deviceType, 'tablet', 'Tablet táctil de 1400px debe detectarse como tablet');
assert.equal(tablet1400.isDesktop, false);
assert.equal(classifyDeviceProfile(tablet1400).desktopPassthrough, false);

// 2D. Laptop táctil híbrida operando con puntero fino + hover -> NO asumir móvil por tener touch
const touchLaptop = detectDeviceCapabilities({
  screenWidth: 1366,
  screenHeight: 768,
  physicalScreenWidth: 1920,
  physicalScreenHeight: 1080,
  pointerPrecision: 'fine',
  canHover: true,
  hasTouchInput: true,
  maxTouchPoints: 10,
  logicalCores: 8,
  estimatedMemoryGB: 16
});
assert.equal(touchLaptop.isHybridDevice, true, 'Identifica correctamente equipo híbrido');
assert.equal(touchLaptop.deviceType, 'desktop', 'Laptop táctil con puntero fino/hover conserva modo desktop');
assert.equal(classifyDeviceProfile(touchLaptop).desktopPassthrough, true);

// 2E. Convertible 2-en-1 acoplado vs modo tablet (cambio a puntero coarse sin hover)
const convertibleTabletMode = detectDeviceCapabilities({
  screenWidth: 1280,
  screenHeight: 800,
  physicalScreenWidth: 1920,
  physicalScreenHeight: 1080,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  maxTouchPoints: 10,
  logicalCores: 4,
  estimatedMemoryGB: 8,
  webglProbe: { level: 'webgl2', rendererHint: 'Intel Iris' }
});
assert.equal(convertibleTabletMode.deviceType, 'tablet', 'Convertible en modo táctil pasa a perfil tablet');
assert.equal(classifyDeviceProfile(convertibleTabletMode).desktopPassthrough, false);

// 2F. Móvil convencional (vertical y horizontal)
const mobilePortrait = detectDeviceCapabilities({
  screenWidth: 390,
  screenHeight: 844,
  physicalScreenWidth: 390,
  physicalScreenHeight: 844,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  maxTouchPoints: 5
});
assert.equal(mobilePortrait.deviceType, 'mobile');

const desktopManager = createAdaptiveExperienceManager({
  environmentOverride: {
    screenWidth: 600,
    screenHeight: 800,
    pointerPrecision: 'fine',
    canHover: true,
    hasTouchInput: false,
    maxTouchPoints: 0,
    logicalCores: 4,
    estimatedMemoryGB: 8
  },
  disableBrowserObservers: false
});
const desktopState = desktopManager.initialize();
assert.equal(desktopManager.isDesktopPassthrough(), true);
assert.equal(desktopState.runtime.isMonitoring, false, 'En escritorio el monitor runtime no debe intervenir');
desktopManager.dispose();
console.log('✅ PC 600px/900px, tablet 1400px, laptop táctil y móvil verificados.');

// =========================================================================
// 3. Cambio de orientación vs Apertura de teclado virtual
// =========================================================================
console.log('\n[Caso 3: Cambio de orientación y apertura del teclado virtual]');

// 3A. Teclado virtual en móvil portrait (390x844 -> 390x360: altura menor al ancho pero sin girar!)
assert.equal(
  shouldReEvaluateOnViewportChange(
    { width: 390, height: 844, orientationAngle: 0 },
    { width: 390, height: 360, orientationAngle: 0 }
  ),
  false,
  'Apertura de teclado virtual (solo cambio de altura) NO debe disparar recalificación'
);

const mobileWithKeyboardOpen = detectDeviceCapabilities({
  screenWidth: 390,
  screenHeight: 360,
  physicalScreenWidth: 390,
  physicalScreenHeight: 844,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  maxTouchPoints: 5
});
assert.equal(mobileWithKeyboardOpen.deviceType, 'mobile', 'Con teclado abierto sigue siendo móvil');

// Teclado virtual en tablet portrait (768x1024 -> 768x420)
const tabletWithKeyboardOpen = detectDeviceCapabilities({
  screenWidth: 768,
  screenHeight: 420,
  physicalScreenWidth: 768,
  physicalScreenHeight: 1024,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  maxTouchPoints: 5
});
assert.equal(tabletWithKeyboardOpen.deviceType, 'tablet', 'Tablet con teclado virtual abierto sigue siendo tablet');

// 3B. Cambio real de orientación (móvil portrait 390x844 -> landscape 844x390)
assert.equal(
  shouldReEvaluateOnViewportChange(
    { width: 390, height: 844, orientationAngle: 0 },
    { width: 844, height: 390, orientationAngle: 90 }
  ),
  true,
  'Cambio real de orientación sí dispara reevaluación'
);
const mobileLandscape = detectDeviceCapabilities({
  screenWidth: 844,
  screenHeight: 390,
  physicalScreenWidth: 844,
  physicalScreenHeight: 390,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  maxTouchPoints: 5
});
assert.equal(mobileLandscape.deviceType, 'mobile', 'Móvil rotado a landscape no debe confundirse con tablet');
console.log('✅ Orientación y teclado virtual validados correctamente.');

// =========================================================================
// 4. Detección WebGL pasiva (cero contextos GPU cuando nada lo requiere)
// =========================================================================
console.log('\n[Caso 4: Detección WebGL pasiva sin contexto innecesario vs verificación explícita]');
const passiveMobileCaps = detectDeviceCapabilities({
  screenWidth: 412,
  screenHeight: 915,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  maxTouchPoints: 5,
  logicalCores: 8,
  estimatedMemoryGB: 8,
  connectionType: '4g',
  hasWebGL2Api: true,
  hasWebGL1Api: true,
  includeWebGLProbe: false
});
assert.equal(passiveMobileCaps.webglLevel, 'webgl2', 'Detecta disponibilidad WebGL2 por API sin crear contexto');
assert.equal(passiveMobileCaps.webglContextVerified, false, 'No creó contexto WebGL innecesario');
assert.equal(classifyDeviceProfile(passiveMobileCaps).id, 'ADVANCED');

const noWebGLApiCaps = detectDeviceCapabilities({
  screenWidth: 412,
  screenHeight: 915,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  hasWebGL2Api: false,
  hasWebGL1Api: false,
  includeWebGLProbe: false
});
assert.equal(noWebGLApiCaps.webglLevel, 'none');
assert.equal(classifyDeviceProfile(noWebGLApiCaps).id, 'BASIC');

assert.equal(inferGpuAcceleration('webgl2', 'Google SwiftShader'), 'software');
const softwareMobile = detectDeviceCapabilities({
  screenWidth: 412,
  screenHeight: 915,
  pointerPrecision: 'coarse',
  canHover: false,
  hasTouchInput: true,
  logicalCores: 4,
  estimatedMemoryGB: 4,
  webglProbe: { level: 'webgl2', rendererHint: 'Google SwiftShader' }
});
assert.equal(softwareMobile.webglContextVerified, true);
assert.equal(classifyDeviceProfile(softwareMobile).id, 'BASIC');
console.log('✅ Detección WebGL sin trabajo GPU innecesario verificada.');

// =========================================================================
// 5. Monitoreo dirigido por actividad, pestaña oculta/visible e inactividad > 2.5s
// =========================================================================
console.log('\n[Caso 5: Ciclo de vida RAF dirigido por actividad, visibilidad e inactividad > 2.5s]');

let fakeNowMs = 1000;
let nextRafHandle = 1;
const scheduledCallbacks = new Map<number, (ts: number) => void>();
const cancelledHandles: number[] = [];
let tabHidden = false;
const hooks: {
  activityTrigger: (() => void) | null;
  visibilityTrigger: ((hidden: boolean) => void) | null;
} = {
  activityTrigger: null,
  visibilityTrigger: null
};

const monitorTransitions: number[] = [];
const monitor = new RuntimePerformanceMonitor(
  (st, transition) => {
    if (transition) monitorTransitions.push(st.degradationLevel);
  },
  {
    windowDurationMs: 500,
    minSamplesPerWindow: 10,
    downgradeFpsThreshold: 42,
    recoveryFpsThreshold: 55,
    downgradeRequiredWindows: 3,
    recoveryRequiredWindows: 4,
    downgradeCooldownMs: 2000,
    recoveryCooldownMs: 4000,
    inactivityTimeoutMs: 2500
  },
  0,
  {
    now: () => fakeNowMs,
    requestFrame: (cb) => {
      const id = nextRafHandle++;
      scheduledCallbacks.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      cancelledHandles.push(id);
      scheduledCallbacks.delete(id);
    },
    isHidden: () => tabHidden,
    onActivityEvents: (trigger) => {
      hooks.activityTrigger = trigger;
      return () => {
        hooks.activityTrigger = null;
      };
    },
    onVisibilityChange: (handler) => {
      hooks.visibilityTrigger = handler;
      return () => {
        hooks.visibilityTrigger = null;
      };
    }
  }
);

const stepMonitorFrame = (deltaMs: number) => {
  fakeNowMs += deltaMs;
  const entries = Array.from(scheduledCallbacks.entries());
  if (entries.length === 0) return false;
  const [id, cb] = entries[0];
  scheduledCallbacks.delete(id);
  cb(fakeNowMs);
  return true;
};

monitor.start();
assert.equal(monitor.getState().isMonitoring, true);
assert.equal(monitor.getState().isSamplingActive, true);
assert.equal(scheduledCallbacks.size, 1, 'Al iniciar programa un RAF inicial breve');

// 5A. Pestaña oculta cancela RAF inmediatamente y suspende muestreo
tabHidden = true;
hooks.visibilityTrigger?.(true);
assert.equal(scheduledCallbacks.size, 0, 'Al ocultar pestaña se cancela el RAF activo');
assert.ok(cancelledHandles.length >= 1, 'cancelFrame fue invocado explícitamente al ocultar');
assert.equal(monitor.getState().isSamplingActive, false);

// 5B. Recuperar visibilidad reanuda correctamente sin salto temporal falso
fakeNowMs += 8000;
tabHidden = false;
hooks.visibilityTrigger?.(false);
assert.equal(monitor.getState().isSamplingActive, true, 'Al recuperar visibilidad reanuda muestreo limpio');
assert.equal(scheduledCallbacks.size, 1, 'RAF re-agendado al recuperar visibilidad');
assert.equal(monitor.getState().degradationLevel, 0, 'El salto de 8s en pestaña oculta no degradó');

// 5C. Inactividad superior a 2.5 segundos suspende automáticamente RAF y muestreo
// Avanzamos frames suaves hasta superar 2500ms sin nuevas interacciones
stepMonitorFrame(16.6); // establece primer timestamp
for (let t = 0; t < 2520; t += 20) {
  stepMonitorFrame(20);
}
assert.equal(monitor.getState().isSamplingActive, false, 'Tras >2.5s sin interacción suspende muestreo');
assert.equal(scheduledCallbacks.size, 0, 'RAF suspendido totalmente durante inactividad (>2.5s)');

// 5D. Reactivación mediante evento de scroll / táctil / pointerdown
assert.ok(hooks.activityTrigger !== null);
hooks.activityTrigger?.();
assert.equal(monitor.getState().isSamplingActive, true, 'Scroll/touch/pointerdown reactiva mediciones');
assert.equal(scheduledCallbacks.size, 1, 'RAF vuelve a programarse tras interacción');

monitor.stop();
assert.equal(scheduledCallbacks.size, 0, 'stop() cancela cualquier RAF remanente');
console.log('✅ Monitoreo dirigido por actividad, pestaña oculta/visible e inactividad >2.5s verificados.');

// =========================================================================
// 6. Histéresis bajo actividad real simulada vs rechazo de inactividad como recuperación
// =========================================================================
console.log('\n[Caso 6: Histéresis, degradación gradual, rechazo de inactividad y recuperación activa]');
const evaluator = new RuntimeHysteresisEvaluator({
  windowDurationMs: 500,
  minSamplesPerWindow: 10,
  downgradeFpsThreshold: 42,
  severeFpsThreshold: 24,
  recoveryFpsThreshold: 55,
  downgradeRequiredWindows: 3,
  recoveryRequiredWindows: 4,
  downgradeCooldownMs: 2000,
  recoveryCooldownMs: 4000,
  inactivityTimeoutMs: 2500,
  enforceActivityTimeout: true
});

let now = 1000;
evaluator.markActivity(now);

const feedActiveWindow = (frameMs: number, count: number) => {
  let lastEvent = null;
  for (let i = 0; i < count; i++) {
    now += frameMs;
    evaluator.markActivity(now); // simula interacción/scroll continuo real
    const ev = evaluator.recordFrame(frameMs, now);
    if (ev) lastEvent = ev;
  }
  return lastEvent;
};

// 6A. Pico aislado no degrada
assert.equal(feedActiveWindow(34, 15), null);
feedActiveWindow(16.6, 31);
assert.equal(evaluator.getState().degradationLevel, 0);

// 6B. Caída persistente bajo actividad real -> Degradación Nivel 0 -> Nivel 1 -> Nivel 2
feedActiveWindow(34, 15);
feedActiveWindow(34, 15);
const deg1 = feedActiveWindow(34, 15);
assert.ok(deg1 && deg1.direction === 'degrade' && deg1.nextLevel === 1, 'Baja a nivel 1');

const tabletHighProfile = classifyDeviceProfile(tablet1400);
const level1Limits = resolveEffectiveProfile(tabletHighProfile, 1);
assert.equal(level1Limits.limits.allowParticles, false, 'Nivel 1 apaga efectos secundarios primero');
assert.equal(level1Limits.limits.allowEssentialAnimations, true);

// Superar cooldown y volver a sufrir caída real -> Nivel 2 (BASIC)
now += 2200;
evaluator.markActivity(now);
feedActiveWindow(36, 14);
feedActiveWindow(36, 14);
const deg2 = feedActiveWindow(36, 14);
assert.ok(deg2 && deg2.direction === 'degrade' && deg2.nextLevel === 2, 'Baja progresivamente a nivel 2');

// 6C. CRÍTICO: Inactividad > 2.5s NO puede interpretarse como recuperación real
now += 4500; // Supera recoveryCooldownMs PERO estuvo inactivo (> 2500ms)
for (let i = 0; i < 60; i++) {
  now += 16.6;
  // NO se llama markActivity() -> inactivo!
  const ev = evaluator.recordFrame(16.6, now);
  assert.equal(ev, null, 'Cuadros sin actividad vigente no deben producir recuperación');
}
assert.equal(evaluator.getState().degradationLevel, 2, 'Inactividad no recupera el perfil');
assert.equal(evaluator.getState().consecutiveRecoveryWindows, 0);

// 6D. Recuperación real cuando vuelve a haber actividad fluida (>= 55 FPS) durante 4 ventanas tras cooldown
evaluator.markActivity(now);
feedActiveWindow(16.6, 31); // estabiliza EMA
feedActiveWindow(16.6, 31); // 1
feedActiveWindow(16.6, 31); // 2
feedActiveWindow(16.6, 31); // 3
const rec1 = feedActiveWindow(16.6, 31); // 4 -> recupera de 2 a 1
assert.ok(rec1 && rec1.direction === 'recover' && rec1.nextLevel === 1, 'Recupera gradualmente bajo actividad real');

console.log('✅ Degradación y recuperación únicamente bajo actividad real simulada verificadas.');

// =========================================================================
// 7. Integración Manager + Monitor en Móvil vs Escritorio Estrecho (900px)
// =========================================================================
console.log('\n[Caso 7: Orquestación completa Manager + Monitor por actividad]');

let mgrNow = 5000;
let mgrHandle = 1;
const mgrRafs = new Map<number, (ts: number) => void>();

const mobileMgr = createAdaptiveExperienceManager({
  environmentOverride: {
    screenWidth: 412,
    screenHeight: 915,
    physicalScreenWidth: 412,
    physicalScreenHeight: 915,
    pointerPrecision: 'coarse',
    canHover: false,
    hasTouchInput: true,
    maxTouchPoints: 5,
    logicalCores: 8,
    estimatedMemoryGB: 8,
    connectionType: '4g',
    hasWebGL2Api: true,
    hasWebGL1Api: true
  },
  hysteresisConfig: {
    windowDurationMs: 400,
    minSamplesPerWindow: 8,
    downgradeFpsThreshold: 42,
    recoveryFpsThreshold: 55,
    downgradeRequiredWindows: 3,
    recoveryRequiredWindows: 3,
    downgradeCooldownMs: 1500,
    recoveryCooldownMs: 3000,
    inactivityTimeoutMs: 2500
  },
  monitorEnvironment: {
    now: () => mgrNow,
    requestFrame: (cb) => {
      const id = mgrHandle++;
      mgrRafs.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      mgrRafs.delete(id);
    },
    isHidden: () => false
  }
});

const observedProfiles: string[] = [];
mobileMgr.subscribe((s) => observedProfiles.push(`${s.activeProfile}:${s.degradationLevel}`));
mobileMgr.initialize();

assert.equal(mobileMgr.getProfile(), 'ADVANCED');
assert.equal(mobileMgr.getState().runtime.isSamplingActive, true);

const pumpManagerFrame = (deltaMs: number) => {
  mgrNow += deltaMs;
  const entries = Array.from(mgrRafs.entries());
  if (entries.length === 0) return false;
  const [id, cb] = entries[0];
  mgrRafs.delete(id);
  cb(mgrNow);
  return true;
};

// Simular caída sostenida mientras usuario interactúa con scroll/táctil
pumpManagerFrame(16.6);
for (let i = 0; i < 45; i++) {
  if (i % 10 === 0) mobileMgr.notifyActivity();
  pumpManagerFrame(34); // ~29 FPS
}
assert.equal(mobileMgr.getState().degradationLevel, 1, 'Manager degrada a nivel 1 tras caída persistente');
assert.equal(mobileMgr.canUseParticles(), false, 'Nivel 1 apaga partículas vía Manager');
assert.equal(mobileMgr.isAnimationAllowed('essential'), true);

// Dejar inactivo > 2500ms (incluso con frames de 16.6ms = 60 FPS) -> suspende RAF sin recuperar falsamente
for (let t = 0; t < 2600; t += 16.6) {
  pumpManagerFrame(16.6);
}
assert.equal(mobileMgr.getState().runtime.isSamplingActive, false, 'Manager refleja suspensión tras >2.5s');
assert.equal(mobileMgr.getState().degradationLevel, 1, 'Inactividad no altera ni recupera nivel por sí sola');
assert.equal(mgrRafs.size, 0);

// Despertar por actividad UI y recuperar bajo frames fluidos
mobileMgr.notifyActivity();
assert.equal(mobileMgr.getState().runtime.isSamplingActive, true, 'Manager despierta muestreo al instante');
mgrNow += 3200;
mobileMgr.notifyActivity();
pumpManagerFrame(16.6);
for (let w = 0; w < 120; w++) {
  if (w % 15 === 0) mobileMgr.notifyActivity();
  pumpManagerFrame(16.6); // 60 FPS fluido bajo interacción real
}
assert.equal(mobileMgr.getState().degradationLevel, 0, 'Manager recupera gradualmente a nivel 0');
assert.equal(mobileMgr.getProfile(), 'ADVANCED');
assert.ok(observedProfiles.length >= 2);
mobileMgr.dispose();
assert.equal(mgrRafs.size, 0);
console.log('✅ Orquestación completa Manager + Monitor verificada.');

console.log('\n============================================================');
console.log('🎉 TODAS LAS PRUEBAS DEL ADAPTIVE EXPERIENCE ENGINE PASARON.');
console.log('============================================================\n');
