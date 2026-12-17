'use client';
import { themeAttributes } from '../themeAttributes';
import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  useAIMarkdownDocument,
  useAIMarkdownState,
  useAIMarkdownTheme,
  type AIMarkdownThemeInfo,
} from '@ai-markdown/react';
import type { OptionalInput } from '@ai-markdown/engine';
import { GeneratingImage } from '../components/GeneratingImage';
import { useImagePreview, type MarkdownImagePreviewOptions } from './imagePreview';
export type { MarkdownImagePreviewOptions } from './imagePreview';
const subscribeClient = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
import type { Element as HastElement } from 'hast';
import {
  getImageGallery,
  isGeneratingImage,
  imageStatusIcon,
  imageStatusText,
  imageIconPaths,
  defaultImageLabels,
  resolveLabels,
  type ImageGallery,
  type ImageIconName,
  type ImageLabels,
  type LabelsOption,
  type ImageLoadStatus,
} from '@ai-markdown/core/components';
import { CURSOR_ENTRY_ATTRIBUTE, type CursorEntry } from '@ai-markdown/core/components';

/**
 * An image tail hides the streaming cursor in every state: the wrapper's
 * loading and error feedback is text, but it is not the model's prose.
 */
const IMAGE_HIDES_CURSOR = { [CURSOR_ENTRY_ATTRIBUTE]: 'deny' satisfies CursorEntry };

export type { ImageIconName, ImageLabels, LabelsOption } from '@ai-markdown/core/components';
export type MarkdownImageProps = ComponentPropsWithoutRef<'img'> & {
  node?: HastElement | undefined;
  'data-status'?: string | undefined;
};
export interface ImageIconProps {
  className?: string;
  'aria-hidden'?: boolean;
}
export type MarkdownImageIcon = ReactNode | ComponentType<ImageIconProps>;
export interface MarkdownImageOptions {
  icons?: OptionalInput<Record<ImageIconName, MarkdownImageIcon>> | undefined;
  /** Images of one document form a gallery. A selector groups by the nearest matching ancestor instead; false disables grouping. */
  group?: string | false | undefined;
  /** False offers no preview. An object configures it: zoom limits and step, `movable`, `wheel`, and the
   * `onOpenChange`, `afterOpenChange`, `onChange` and `onTransform` callbacks. */
  preview?: boolean | MarkdownImagePreviewOptions | undefined;
  /** Text of the thumbnail and the preview, as overrides of the English defaults. A function is called at a fixed place in every render, so it may call hooks. */
  labels?: LabelsOption<ImageLabels> | undefined;
}
function ImageIcon({ name, icons }: { name: ImageIconName; icons?: MarkdownImageOptions['icons'] }) {
  const custom = icons?.[name];
  return (
    <span className="aimd-image-icon" aria-hidden="true" data-image-icon={name}>
      {custom !== undefined ? (
        typeof custom === 'function' ||
        (typeof custom === 'object' &&
          custom !== null &&
          '$$typeof' in custom &&
          [Symbol.for('react.memo'), Symbol.for('react.forward_ref'), Symbol.for('react.lazy')].includes(
            custom.$$typeof as symbol
          )) ? (
          createElement(custom as ComponentType<ImageIconProps>, { 'aria-hidden': true })
        ) : (
          (custom as ReactNode)
        )
      ) : (
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          {imageIconPaths[name].map((d, i) => (
            <path key={i} d={d} />
          ))}
        </svg>
      )}
    </span>
  );
}
/** Configure once, then register the result directly as customComponents.img. */
export function createMarkdownImage({
  icons,
  group,
  preview: previewOption = true,
  labels: configuredLabels,
}: MarkdownImageOptions = {}) {
  const allowPreview = previewOption !== false;
  const previewOptions = typeof previewOption === 'object' ? previewOption : undefined;
  function feedback(status: 'loading' | 'error', labels: ImageLabels, alt?: string) {
    return (
      <span className="aimd-image-feedback" role={status === 'error' ? 'alert' : 'status'}>
        <ImageIcon name={imageStatusIcon(status)} icons={icons} />
        <span>{imageStatusText(status, labels, alt)}</span>
      </span>
    );
  }
  function ResolvedImage({
    theme,
    labels,
    ...props
  }: MarkdownImageProps & { theme: AIMarkdownThemeInfo; labels: ImageLabels }) {
    const mounted = useSyncExternalStore(subscribeClient, clientSnapshot, serverSnapshot);
    const { scope: documentScope } = useAIMarkdownDocument();
    const image = useRef<HTMLImageElement>(null),
      trigger = useRef<HTMLButtonElement>(null);
    const [enabled, setEnabled] = useState(false),
      [status, setStatus] = useState<ImageLoadStatus>('loading'),
      [loadedSource, setLoadedSource] = useState(''),
      [multi, setMulti] = useState(false);
    const galleryRef = useRef<ImageGallery | undefined>(undefined);
    // The preview follows the gallery by itself; it closes when its image leaves it.
    const preview = useImagePreview({
      renderIcon: (name) => <ImageIcon name={name} icons={icons} />,
      labels,
      preview: previewOptions,
      // The trigger may be partly or wholly off screen by now; focus must not scroll the page to it.
      onClosed: () => trigger.current?.focus({ preventScroll: true }),
    });
    const closePreview = preview.close;
    const [source, setSource] = useState({ src: props.src, srcSet: props.srcSet });
    if (source.src !== props.src || source.srcSet !== props.srcSet) {
      setSource({ src: props.src, srcSet: props.srcSet });
      setStatus('loading');
    }
    useEffect(() => {
      const update = () => {
        const parent = image.current?.closest('.aimd-image');
        const allowed =
          allowPreview &&
          Boolean(props.src || props.srcSet) &&
          !parent?.closest('a,button,[role="link"],[role="button"]');
        setEnabled(allowed);
        if (!allowed) closePreview();
      };
      update();
      const observer = new MutationObserver(update);
      let parent = image.current?.closest('.aimd-image');
      while (parent) {
        observer.observe(parent, { attributes: true, attributeFilter: ['role', 'href'] });
        parent = parent.parentElement;
      }
      return () => observer.disconnect();
    }, [props.src, props.srcSet, closePreview]);
    // A cached image may have finished before hydration attached its load listener.
    const attachImage = useCallback(
      (element: HTMLImageElement | null) => {
        image.current = element;
        if (element?.complete && (props.src || props.srcSet)) setStatus(element.naturalWidth > 0 ? 'ready' : 'error');
      },
      [props.src, props.srcSet]
    );
    useEffect(() => {
      const element = image.current;
      if (!element || !enabled || status !== 'ready') return;
      const scope =
        group === undefined ? documentScope : group === false ? element : (element.closest(group) ?? element);
      const gallery = getImageGallery(scope);
      // Every ready image hears each change; none of them sorts the list for it.
      const sync = () => setMulti(gallery.size() > 1);
      const unsubscribe = gallery.subscribe(sync);
      galleryRef.current = gallery;
      gallery.set({
        id: element,
        src: element.currentSrc || props.src || '',
        alt: props.alt ?? '',
        precedes: (other) => Boolean(element.compareDocumentPosition(other as Node) & 4),
      });
      sync();
      return () => {
        unsubscribe();
        gallery.remove(element);
        if (galleryRef.current === gallery) galleryRef.current = undefined;
      };
    }, [enabled, status, props.src, props.srcSet, props.alt, loadedSource, documentScope]);
    const openPreview = () => {
      if (enabled && status === 'ready' && galleryRef.current && image.current)
        preview.open(galleryRef.current, image.current);
    };
    const img = (
      <img
        {...props}
        ref={attachImage}
        onClick={(event) => {
          props.onClick?.(event);
          if (!event.isPropagationStopped() && !event.defaultPrevented) openPreview();
        }}
        style={{ ...props.style, ...(mounted && status !== 'ready' ? { opacity: 0 } : {}) }}
        onLoad={(event) => {
          setStatus('ready');
          setLoadedSource(event.currentTarget.currentSrc);
          props.onLoad?.(event);
        }}
        onError={(event) => {
          setStatus('error');
          props.onError?.(event);
        }}
      />
    );
    return (
      <>
        <span
          className="aimd-image"
          {...themeAttributes(theme)}
          data-status={mounted ? status : undefined}
          {...IMAGE_HIDES_CURSOR}
        >
          {/* Keep the hydrated image in the same slot when preview eligibility changes. */}
          {img}
          {mounted && status !== 'ready' && feedback(status, labels, props.alt)}
          {enabled && (
            <button
              className="aimd-image-trigger"
              type="button"
              ref={trigger}
              disabled={status !== 'ready'}
              aria-label={
                status === 'ready' ? labels.open(props.alt ?? '') : imageStatusText(status, labels, props.alt)
              }
              onClick={openPreview}
            >
              {status === 'ready' && (
                <span className="aimd-image-cover">
                  <ImageIcon name={multi ? 'gallery' : 'preview'} icons={icons} />
                </span>
              )}
            </button>
          )}
        </span>
        {preview.element}
      </>
    );
  }

  return function MarkdownImage({ node: _node, ...props }: MarkdownImageProps) {
    const labels = resolveLabels(defaultImageLabels, configuredLabels);
    const theme = useAIMarkdownTheme();
    const { streaming } = useAIMarkdownState();
    if (!isGeneratingImage(props)) return <ResolvedImage {...props} theme={theme} labels={labels} />;
    // An image whose URL never finished. While the message streams it is
    // still being written: a chip. Once the message has ended it is an image
    // that failed, drawn as the image box in its failed state.
    if (streaming)
      return (
        <GeneratingImage
          alt={props.alt}
          labels={labels}
          icon={<ImageIcon name="placeholder" icons={icons} />}
          {...themeAttributes(theme)}
        />
      );
    return (
      <span className="aimd-image" {...themeAttributes(theme)} data-status="error" {...IMAGE_HIDES_CURSOR}>
        {feedback('error', labels, props.alt)}
      </span>
    );
  };
}
export const MarkdownImage = createMarkdownImage();
