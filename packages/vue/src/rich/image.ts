import { useAIMarkdownDocument, useAIMarkdownState, useAIMarkdownTheme } from '../context';
import { onActiveMount } from '../activeMount';
import { themeAttributes } from '../themeAttributes';
import type { OptionalInput } from '@ai-markdown/engine';
import type { Element } from 'hast';
import type { RichComponent } from './types';
import { generatingImage } from '../generatingImage';
import { useImagePreview, type MarkdownImagePreviewOptions } from './imagePreview';
export type { MarkdownImagePreviewOptions } from './imagePreview';
import {
  defineComponent,
  h,
  isVNode,
  mergeProps,
  onMounted,
  ref,
  watch,
  nextTick,
  type Component,
  type DefineComponent,
  type ImgHTMLAttributes,
  type PropType,
  type VNodeChild,
} from 'vue';
import {
  getImageGallery,
  isGeneratingImage,
  imageStatusIcon,
  imageStatusText,
  imageIconPaths,
  type ImageGallery,
  type ImageIconName,
  type ImageLabels,
  type ImageLoadStatus,
  type LabelsOption,
  defaultImageLabels,
  resolveLabels,
} from '@ai-markdown/core/components';
import { CURSOR_ENTRY_ATTRIBUTE, type CursorEntry } from '@ai-markdown/core/components';

/**
 * An image tail hides the streaming cursor in every state: the wrapper's
 * loading and error feedback is text, but it is not the model's prose.
 */
const IMAGE_HIDES_CURSOR = { [CURSOR_ENTRY_ATTRIBUTE]: 'deny' satisfies CursorEntry };

export type { ImageIconName, ImageLabels, LabelsOption } from '@ai-markdown/core/components';
export type MarkdownImageProps = ImgHTMLAttributes & {
  node?: Element | undefined;
  'data-status'?: string | undefined;
};
export interface ImageIconProps {
  class?: string | undefined;
  'aria-hidden'?: boolean | undefined;
}
// Vue includes class in every component instance's $props, typed as unknown.
export type MarkdownImageIcon = VNodeChild | RichComponent<ImageIconProps, Omit<ImageIconProps, 'class'>>;
export interface MarkdownImageOptions {
  icons?: OptionalInput<Record<ImageIconName, MarkdownImageIcon>> | undefined;
  /** Images of one document form a gallery. A selector groups by the nearest matching ancestor instead; false disables grouping. */
  group?: string | false | undefined;
  /** False offers no preview. An object configures it: zoom limits and step, `movable`, `wheel`, and the
   * `onOpenChange`, `afterOpenChange`, `onChange` and `onTransform` callbacks. */
  preview?: boolean | MarkdownImagePreviewOptions | undefined;
  /** Text of the thumbnail and the preview, as overrides of the English defaults. A function is read on every render. */
  labels?: LabelsOption<ImageLabels> | undefined;
}
function icon(name: ImageIconName, icons?: MarkdownImageOptions['icons']) {
  const custom = icons?.[name];
  return h('span', { class: 'aimd-image-icon', 'aria-hidden': 'true', 'data-image-icon': name }, [
    custom !== undefined
      ? typeof custom === 'function' ||
        (typeof custom === 'object' && custom !== null && !isVNode(custom) && !Array.isArray(custom))
        ? h(custom as Component<ImageIconProps>, { 'aria-hidden': true })
        : (custom as VNodeChild)
      : h(
          'svg',
          {
            viewBox: '0 0 24 24',
            width: 24,
            height: 24,
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': 2,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            focusable: 'false',
          },
          imageIconPaths[name].map((d) => h('path', { d }))
        ),
  ]);
}
/** Configure once, then register the result directly as customComponents.img. */
export function createMarkdownImage({
  icons,
  group,
  preview: previewOption = true,
  labels: configuredLabels,
}: MarkdownImageOptions = {}): DefineComponent<MarkdownImageProps> {
  const allowPreview = previewOption !== false;
  const previewOptions = typeof previewOption === 'object' ? previewOption : undefined;
  function feedback(state: 'loading' | 'error', labels: ImageLabels, alt: string) {
    return h('span', { class: 'aimd-image-feedback', role: state === 'error' ? 'alert' : 'status' }, [
      icon(imageStatusIcon(state), icons),
      h('span', imageStatusText(state, labels, alt)),
    ]);
  }
  const ResolvedImage = defineComponent({
    name: 'ResolvedMarkdownImage',
    inheritAttrs: false,
    props: { labels: { type: Object as PropType<ImageLabels>, required: true } },
    setup(props, { attrs }) {
      const theme = useAIMarkdownTheme();
      const markdownDocument = useAIMarkdownDocument();
      const image = ref<HTMLImageElement>(),
        trigger = ref<HTMLButtonElement>();
      const mounted = ref(false);
      const active = ref(false);
      const enabled = ref(false),
        multi = ref(false),
        status = ref<ImageLoadStatus>('loading'),
        loadedSource = ref('');
      let currentGallery: ImageGallery | undefined;
      // The preview follows the gallery by itself; it closes when its image leaves it.
      const preview = useImagePreview({
        renderIcon: (name) => icon(name, icons),
        labels: () => props.labels,
        preview: previewOptions,
        // The trigger may be partly or wholly off screen by now; focus must not scroll the page to it.
        onClosed: () => trigger.value?.focus({ preventScroll: true }),
      });
      let observer: MutationObserver | undefined;
      const update = () => {
        const parent = image.value?.closest('.aimd-image');
        enabled.value =
          allowPreview &&
          Boolean(attrs.src || attrs.srcset || attrs.srcSet) &&
          !parent?.closest('a,button,[role="link"],[role="button"]');
        if (!enabled.value) preview.close();
      };
      const observe = () => {
        observer?.disconnect();
        update();
        observer = new MutationObserver(update);
        let parent = image.value?.closest('.aimd-image');
        while (parent) {
          observer.observe(parent, { attributes: true, attributeFilter: ['role', 'href'] });
          parent = parent.parentElement;
        }
      };
      const syncCached = () => {
        const element = image.value;
        if (element?.complete && (attrs.src || attrs.srcset || attrs.srcSet))
          status.value = element.naturalWidth > 0 ? 'ready' : 'error';
      };
      onActiveMount(
        () => {
          if (active.value) return;
          active.value = true;
          // KeepAlive restores the outer ancestors when it moves the view back into the page.
          observe();
        },
        () => {
          active.value = false;
          observer?.disconnect();
        }
      );
      onMounted(() => {
        mounted.value = true;
        syncCached();
      });
      watch([() => attrs.src, () => attrs.srcset, () => attrs.srcSet], () => {
        preview.close();
        status.value = 'loading';
        void nextTick(() => {
          if (active.value) observe();
          syncCached();
        });
      });
      watch(
        [
          active,
          enabled,
          status,
          () => attrs.src,
          () => attrs.srcset,
          () => attrs.srcSet,
          () => attrs.alt,
          loadedSource,
          markdownDocument.scope,
        ],
        (_, __, onCleanup) => {
          const element = image.value;
          if (!active.value || !element || !enabled.value || status.value !== 'ready') {
            multi.value = false;
            return;
          }
          const scope =
            group === undefined
              ? markdownDocument.scope.value
              : group === false
                ? element
                : (element.closest(group) ?? element);
          const gallery = getImageGallery(scope);
          // Every ready image hears each change; none of them sorts the list for it.
          const sync = () => {
            multi.value = gallery.size() > 1;
          };
          const unsubscribe = gallery.subscribe(sync);
          currentGallery = gallery;
          gallery.set({
            id: element,
            src: element.currentSrc || String(attrs.src ?? ''),
            alt: String(attrs.alt ?? ''),
            precedes: (other) => Boolean(element.compareDocumentPosition(other as Node) & 4),
          });
          sync();
          onCleanup(() => {
            unsubscribe();
            gallery.remove(element);
            if (currentGallery === gallery) currentGallery = undefined;
          });
        },
        { flush: 'post' }
      );
      const openPreview = () => {
        if (enabled.value && status.value === 'ready' && currentGallery && image.value)
          preview.open(currentGallery, image.value);
      };
      const listeners = {
        onLoad(event: Event) {
          status.value = 'ready';
          loadedSource.value = (event.currentTarget as HTMLImageElement).currentSrc;
        },
        onError() {
          status.value = 'error';
        },
      };
      return () => {
        const { labels } = props;
        const alt = String(attrs.alt ?? '');
        const img = h(
          'img',
          mergeProps(listeners, attrs, {
            ref: image,
            onClick(event: MouseEvent) {
              if (!event.cancelBubble && !event.defaultPrevented) openPreview();
            },
            style: mounted.value && status.value !== 'ready' ? { opacity: 0 } : undefined,
          })
        );
        return [
          h(
            'span',
            {
              class: 'aimd-image',
              ...themeAttributes(theme),
              'data-status': mounted.value ? status.value : undefined,
              ...IMAGE_HIDES_CURSOR,
            },
            [
              // The hydrated image stays mounted while the trigger appears or disappears.
              img,
              mounted.value && status.value !== 'ready' && feedback(status.value, labels, alt),
              enabled.value &&
                h(
                  'button',
                  {
                    ref: trigger,
                    type: 'button',
                    disabled: status.value !== 'ready',
                    class: 'aimd-image-trigger',
                    'aria-label':
                      status.value === 'ready' ? labels.open(alt) : imageStatusText(status.value, labels, alt),
                    onClick: openPreview,
                  },
                  status.value === 'ready'
                    ? [h('span', { class: 'aimd-image-cover' }, [icon(multi.value ? 'gallery' : 'preview', icons)])]
                    : []
                ),
            ]
          ),
          preview.render(),
        ];
      };
    },
  });

  return defineComponent({
    name: 'MarkdownImage',
    inheritAttrs: false,
    props: { node: Object as PropType<Element> },
    setup(_, { attrs }) {
      const theme = useAIMarkdownTheme();
      const state = useAIMarkdownState();
      return () => {
        const labels = resolveLabels(defaultImageLabels, configuredLabels);
        if (!isGeneratingImage(attrs)) return h(ResolvedImage, { ...attrs, labels });
        const alt = String(attrs.alt ?? '');
        // An image whose URL never finished. While the message streams it is
        // still being written: a chip. Once the message has ended it is an
        // image that failed, drawn as the image box in its failed state.
        if (state.streaming) return generatingImage(alt, labels, icon('placeholder', icons), themeAttributes(theme));
        return h(
          'span',
          { class: 'aimd-image', ...themeAttributes(theme), 'data-status': 'error', ...IMAGE_HIDES_CURSOR },
          [feedback('error', labels, alt)]
        );
      };
    },
  }) as DefineComponent<MarkdownImageProps>;
}
export const MarkdownImage = createMarkdownImage();
