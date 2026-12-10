import { getCurrentInstance, onActivated, onDeactivated, onMounted, onUnmounted } from 'vue';

/** A cached view can mount new descendants while its DOM is off screen. */
export function onActiveMount(start: () => void, stop: () => void) {
  const instance = getCurrentInstance();
  onMounted(() => {
    for (let current = instance; current; current = current.parent) {
      if (current.isDeactivated) return;
    }
    start();
  });
  onActivated(start);
  onDeactivated(stop);
  onUnmounted(stop);
}
