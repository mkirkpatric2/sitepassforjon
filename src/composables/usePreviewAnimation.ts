import { ref, computed } from 'vue';
import type { ActorCommand, BackgroundCommand, AnimationCommand } from '@/types/dialog';
import type {
  ActorAnimationState,
  BackgroundAnimationState,
  ActorPreviewState
} from '@/types/editor';

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

/** Calculate shake/wiggle rotation using sine wave */
function calculateOscillatingRotation(
  progress: number,
  degrees: number,
  oscillations: number
): number {
  // Sin wave that completes `oscillations` full cycles, with amplitude decay
  const decay = 1 - progress;
  return Math.sin(progress * oscillations * 2 * Math.PI) * degrees * decay;
}

/** Calculate rotate animation progress toward target angle */
function calculateRotateProgress(progress: number, startAngle: number, targetAngle: number): number {
  return lerp(startAngle, targetAngle, easeOutQuad(progress));
}

/** Calculate slam scale animation */
function calculateSlamScale(
  progress: number,
  maxScale: number,
  growRatio: number
): number {
  if (progress < growRatio) {
    // Growing phase
    const growProgress = progress / growRatio;
    return lerp(1, maxScale, easeOutQuad(growProgress));
  } else {
    // Shrinking phase (snap back)
    const shrinkProgress = (progress - growRatio) / (1 - growRatio);
    return lerp(maxScale, 1, shrinkProgress * shrinkProgress);
  }
}

/** Get effective duration for an animation (handles colorOverlay 2x for flash) */
function getEffectiveDuration(anim: AnimationCommand): number {
  const baseDuration = anim.duration ?? 0.3;
  // ColorOverlay with persist: false doubles the duration (fade in + fade out)
  if (anim.type === 'colorOverlay' && !anim.persist) {
    return baseDuration * 2;
  }
  return baseDuration;
}

/** Calculate color overlay animation opacity */
function calculateColorOverlayOpacity(progress: number, persist: boolean): number {
  if (persist) {
    // Fade in and stay at full
    return easeOutQuad(progress);
  }
  // Flash effect: fade in to full, then fade out
  if (progress < 0.5) {
    return progress * 2;
  }
  return (1 - progress) * 2;
}

/** Create default effect animation state */
function createDefaultEffectState(): Pick<
  ActorAnimationState,
  | 'effectType'
  | 'effectProgress'
  | 'effectDuration'
  | 'effectParams'
  | 'isEffectAnimating'
  | 'baseRotation'
  | 'rotation'
  | 'scale'
  | 'colorTint'
> {
  return {
    effectType: 'none',
    effectProgress: 0,
    effectDuration: 0,
    effectParams: null,
    isEffectAnimating: false,
    baseRotation: 0,
    rotation: 0,
    scale: 1,
    colorTint: null
  };
}

function getSlideStartPosition(cmd: ActorCommand): { x: number; y: number } {
  if (cmd.slideFromX !== undefined && cmd.slideFromY !== undefined) {
    return { x: cmd.slideFromX, y: cmd.slideFromY };
  }
  // Auto-edge: enter from nearest horizontal edge
  if (cmd.x < 0.5) {
    return { x: -0.3, y: cmd.y };
  }
  return { x: 1.3, y: cmd.y };
}

function getSlideEndPosition(
  cmd: ActorCommand,
  currentPos: { x: number; y: number }
): { x: number; y: number } {
  if (cmd.slideToX !== undefined && cmd.slideToY !== undefined) {
    return { x: cmd.slideToX, y: cmd.slideToY };
  }
  // Auto-edge: exit to nearest horizontal edge
  if (currentPos.x < 0.5) {
    return { x: -0.3, y: currentPos.y };
  }
  return { x: 1.3, y: currentPos.y };
}

export function usePreviewAnimation() {
  const actorAnimations = ref<Map<string, ActorAnimationState>>(new Map());
  const backgroundAnimation = ref<BackgroundAnimationState | null>(null);
  const lastFrameTime = ref(0);
  const animationFrameId = ref<number | null>(null);
  const onAnimationFrame = ref<(() => void) | null>(null);

  const isAnimating = computed(() => {
    if (backgroundAnimation.value?.isAnimating) return true;
    for (const anim of actorAnimations.value.values()) {
      if (anim.isAnimating || anim.isEffectAnimating) return true;
    }
    return false;
  });

  function startActorShow(
    cmd: ActorCommand,
    _texture: string,
    _scale: number
  ): ActorAnimationState {
    const startOpacity = cmd.transition === 'instant' ? 1 : 0;
    const start =
      cmd.transition === 'slide'
        ? getSlideStartPosition(cmd)
        : { x: cmd.x, y: cmd.y };

    const hasEffect = !!(cmd.animation && cmd.animation.type !== 'none');
    const effectState = createDefaultEffectState();
    if (hasEffect && cmd.animation) {
      effectState.effectType = cmd.animation.type;
      effectState.effectDuration = getEffectiveDuration(cmd.animation);
      effectState.effectParams = cmd.animation;
    }

    return {
      actorId: cmd.id,
      x: start.x,
      y: start.y,
      opacity: startOpacity,
      startX: start.x,
      startY: start.y,
      targetX: cmd.x,
      targetY: cmd.y,
      startOpacity,
      targetOpacity: 1,
      transitionProgress: cmd.transition === 'instant' ? 1 : 0,
      transitionDuration: cmd.duration,
      transitionType: cmd.transition,
      isAnimating: cmd.transition !== 'instant' || hasEffect,
      ...effectState
    };
  }

  function startActorHide(
    cmd: ActorCommand,
    currentState: ActorPreviewState
  ): ActorAnimationState {
    const end =
      cmd.transition === 'slide'
        ? getSlideEndPosition(cmd, currentState)
        : { x: currentState.x, y: currentState.y };

    return {
      actorId: cmd.id,
      x: currentState.x,
      y: currentState.y,
      opacity: currentState.opacity,
      startX: currentState.x,
      startY: currentState.y,
      targetX: end.x,
      targetY: end.y,
      startOpacity: currentState.opacity,
      targetOpacity: 0,
      transitionProgress: cmd.transition === 'instant' ? 1 : 0,
      transitionDuration: cmd.duration,
      transitionType: cmd.transition,
      isAnimating: cmd.transition !== 'instant',
      ...createDefaultEffectState()
    };
  }

  function startActorMove(
    cmd: ActorCommand,
    currentState: ActorPreviewState
  ): ActorAnimationState {
    const hasEffect = !!(cmd.animation && cmd.animation.type !== 'none');
    const effectState = createDefaultEffectState();
    if (hasEffect && cmd.animation) {
      effectState.effectType = cmd.animation.type;
      effectState.effectDuration = getEffectiveDuration(cmd.animation);
      effectState.effectParams = cmd.animation;
    }

    return {
      actorId: cmd.id,
      x: currentState.x,
      y: currentState.y,
      opacity: currentState.opacity,
      startX: currentState.x,
      startY: currentState.y,
      targetX: cmd.x,
      targetY: cmd.y,
      startOpacity: currentState.opacity,
      targetOpacity: currentState.opacity,
      transitionProgress: cmd.transition === 'instant' ? 1 : 0,
      transitionDuration: cmd.duration,
      transitionType: cmd.transition,
      isAnimating: cmd.transition !== 'instant' || hasEffect,
      ...effectState
    };
  }

  function animateActor(
    cmd: ActorCommand,
    currentState: ActorPreviewState | null,
    texture: string,
    scale: number
  ) {
    let anim: ActorAnimationState;

    if (cmd.action === 'show') {
      anim = startActorShow(cmd, texture, scale);
    } else if (cmd.action === 'hide' && currentState) {
      anim = startActorHide(cmd, currentState);
    } else if (cmd.action === 'move' && currentState) {
      anim = startActorMove(cmd, currentState);
    } else {
      return;
    }

    actorAnimations.value.set(cmd.id, anim);

    if (anim.isAnimating && !animationFrameId.value) {
      lastFrameTime.value = performance.now();
      animationFrameId.value = requestAnimationFrame(tick);
    }
  }

  function animateBackground(
    cmd: BackgroundCommand,
    currentBackground: string | null
  ) {
    if (cmd.transition === 'instant') {
      backgroundAnimation.value = null;
      return;
    }

    backgroundAnimation.value = {
      oldImage: currentBackground,
      newImage: cmd.image,
      opacity: 0,
      transitionProgress: 0,
      transitionDuration: cmd.duration,
      transitionType: cmd.transition,
      isAnimating: true
    };

    if (!animationFrameId.value) {
      lastFrameTime.value = performance.now();
      animationFrameId.value = requestAnimationFrame(tick);
    }
  }

  function tick(timestamp: number) {
    const deltaTime = (timestamp - lastFrameTime.value) / 1000;
    lastFrameTime.value = timestamp;

    // Update actor animations
    for (const [, anim] of actorAnimations.value) {
      // Update transition animation
      if (anim.isAnimating) {
        anim.transitionProgress += deltaTime / anim.transitionDuration;
        if (anim.transitionProgress >= 1) {
          anim.transitionProgress = 1;
          anim.isAnimating = false;
          // Start effect animation after transition completes
          if (anim.effectType !== 'none' && !anim.isEffectAnimating) {
            anim.isEffectAnimating = true;
            anim.effectProgress = 0;
          }
        }

        const t = easeOutQuad(anim.transitionProgress);
        anim.x = lerp(anim.startX, anim.targetX, t);
        anim.y = lerp(anim.startY, anim.targetY, t);
        anim.opacity = lerp(anim.startOpacity, anim.targetOpacity, t);
      }

      // Update effect animation
      if (anim.isEffectAnimating && anim.effectParams) {
        const params = anim.effectParams;
        anim.effectProgress += deltaTime / anim.effectDuration;
        if (anim.effectProgress >= 1) {
          anim.effectProgress = 1;
          anim.isEffectAnimating = false;
          // Reset visual properties based on effect type
          if (anim.effectType === 'rotate') {
            // Persist rotation after rotate animation
            const targetAngle = params.angle ?? 45;
            anim.baseRotation = targetAngle;
            anim.rotation = targetAngle;
          } else {
            // Shake/wiggle/slam return to baseRotation
            anim.rotation = anim.baseRotation;
          }
          anim.scale = 1;
          // For colorOverlay with persist: true, keep the tint
          if (anim.effectType === 'colorOverlay' && params.persist && params.color) {
            const blendStrength = params.color.length === 4 ? params.color[3] : 1.0;
            anim.colorTint = [params.color[0], params.color[1], params.color[2], blendStrength];
          } else {
            anim.colorTint = null;
          }
        } else {
          // Calculate visual properties based on effect type
          switch (anim.effectType) {
            case 'shake':
              anim.rotation = anim.baseRotation + calculateOscillatingRotation(
                anim.effectProgress,
                params.degrees ?? 5,
                params.oscillations ?? 3
              );
              break;
            case 'wiggle':
              anim.rotation = anim.baseRotation + calculateOscillatingRotation(
                anim.effectProgress,
                params.degrees ?? 20,
                params.oscillations ?? 2
              );
              break;
            case 'rotate':
              anim.rotation = calculateRotateProgress(
                anim.effectProgress,
                anim.baseRotation,
                params.angle ?? 45
              );
              break;
            case 'slam':
              anim.scale = calculateSlamScale(
                anim.effectProgress,
                params.slamScale ?? 1.3,
                params.growRatio ?? 0.7
              );
              break;
            case 'colorOverlay':
              if (params.color) {
                const persist = params.persist ?? false;
                const blendStrength = params.color.length === 4 ? params.color[3] : 1.0;
                const animOpacity = calculateColorOverlayOpacity(anim.effectProgress, persist);
                anim.colorTint = [
                  params.color[0],
                  params.color[1],
                  params.color[2],
                  animOpacity * blendStrength
                ];
              }
              break;
          }
        }
      }
    }

    // Update background animation
    if (backgroundAnimation.value?.isAnimating) {
      const bg = backgroundAnimation.value;
      bg.transitionProgress += deltaTime / bg.transitionDuration;
      if (bg.transitionProgress >= 1) {
        bg.transitionProgress = 1;
        bg.isAnimating = false;
      }
      const t = easeOutQuad(bg.transitionProgress);
      bg.opacity = t;
    }

    // Notify listener
    onAnimationFrame.value?.();

    // Continue or stop loop
    if (isAnimating.value) {
      animationFrameId.value = requestAnimationFrame(tick);
    } else {
      animationFrameId.value = null;
    }
  }

  function skipToEnd() {
    for (const anim of actorAnimations.value.values()) {
      anim.transitionProgress = 1;
      anim.x = anim.targetX;
      anim.y = anim.targetY;
      anim.opacity = anim.targetOpacity;
      anim.isAnimating = false;
      // Also skip effect animation
      anim.effectProgress = 1;
      anim.isEffectAnimating = false;
      // Persist rotation for rotate effect, otherwise reset to base
      if (anim.effectType === 'rotate' && anim.effectParams) {
        const targetAngle = anim.effectParams.angle ?? 45;
        anim.baseRotation = targetAngle;
        anim.rotation = targetAngle;
      } else {
        anim.rotation = anim.baseRotation;
      }
      anim.scale = 1;
      anim.colorTint = null;
    }

    if (backgroundAnimation.value) {
      backgroundAnimation.value.transitionProgress = 1;
      backgroundAnimation.value.opacity = 1;
      backgroundAnimation.value.isAnimating = false;
    }

    if (animationFrameId.value) {
      cancelAnimationFrame(animationFrameId.value);
      animationFrameId.value = null;
    }
  }

  /** Create a static animation state for an actor (no transition animation) */
  function createStaticActorState(
    actorId: string,
    x: number,
    y: number,
    opacity: number
  ): ActorAnimationState {
    return {
      actorId,
      x,
      y,
      opacity,
      startX: x,
      startY: y,
      targetX: x,
      targetY: y,
      startOpacity: opacity,
      targetOpacity: opacity,
      transitionProgress: 1,
      transitionDuration: 0,
      transitionType: 'instant',
      isAnimating: false,
      ...createDefaultEffectState()
    };
  }

  /** Trigger effect animation on an actor (for preview button) */
  function triggerEffectAnimation(
    actorId: string,
    params: AnimationCommand,
    actorState?: { x: number; y: number; opacity: number } | null
  ) {
    let anim = actorAnimations.value.get(actorId);

    // Create entry if missing and we have actor state
    if (!anim && actorState) {
      anim = createStaticActorState(actorId, actorState.x, actorState.y, actorState.opacity);
      actorAnimations.value.set(actorId, anim);
    }

    if (!anim) return;

    // Set effect params and start
    anim.effectType = params.type;
    anim.effectDuration = getEffectiveDuration(params);
    anim.effectParams = params;
    anim.effectProgress = 0;
    anim.isEffectAnimating = true;
    anim.rotation = anim.baseRotation;  // Start from current base rotation
    anim.scale = 1;
    anim.colorTint = null;

    // Start animation loop if not running
    if (!animationFrameId.value) {
      lastFrameTime.value = performance.now();
      animationFrameId.value = requestAnimationFrame(tick);
    }
  }

  function clearAnimations() {
    actorAnimations.value.clear();
    backgroundAnimation.value = null;
    if (animationFrameId.value) {
      cancelAnimationFrame(animationFrameId.value);
      animationFrameId.value = null;
    }
  }

  function getActorAnimState(actorId: string): ActorAnimationState | undefined {
    return actorAnimations.value.get(actorId);
  }

  function removeActorAnimation(actorId: string) {
    actorAnimations.value.delete(actorId);
  }

  function setOnAnimationFrame(callback: () => void) {
    onAnimationFrame.value = callback;
  }

  return {
    actorAnimations,
    backgroundAnimation,
    isAnimating,
    animateActor,
    animateBackground,
    skipToEnd,
    clearAnimations,
    getActorAnimState,
    removeActorAnimation,
    setOnAnimationFrame,
    triggerEffectAnimation
  };
}
