import {
  getCurrentInstance,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  onUnmounted,
  shallowRef,
} from 'vue';

// A cached view can mount new descendants while its DOM is off screen.
function isCached(instance: ReturnType<typeof getCurrentInstance>) {
  for (let current = instance; current; current = current.parent) {
    if (current.isDeactivated) return true;
  }
  return false;
}

export function onActiveMount(start: () => void, stop: () => void) {
  const instance = getCurrentInstance();
  onMounted(() => {
    if (!isCached(instance)) start();
  });
  onActivated(start);
  onDeactivated(stop);
  onUnmounted(stop);
}

/** Initial renders (including SSR) can read synchronous results. Only an
 * active view may start work. KeepAlive can stop and restart the same session. */
export function useViewPhase(release?: () => void) {
  const phase = shallowRef<'initial' | 'active' | 'inactive'>(isCached(getCurrentInstance()) ? 'inactive' : 'initial');
  const stop = () => {
    if (phase.value === 'inactive') return;
    phase.value = 'inactive';
    release?.();
  };
  onActiveMount(() => {
    phase.value = 'active';
  }, stop);
  onBeforeUnmount(stop);
  return phase;
}
