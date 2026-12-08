import { expect, userEvent, waitFor, within } from 'storybook/test';

export function checkGeneratingChip(canvas: HTMLElement, label = 'Generating…', count = 1) {
  const chips = canvas.querySelectorAll('.aimd-image-generating');
  expect(chips).toHaveLength(count);
  for (const chip of chips) expect(chip).toHaveTextContent(label);
  expect(canvas.querySelector('img')).toBeNull();
}

export function checkRichGeneratingChip(canvas: HTMLElement) {
  checkGeneratingChip(canvas, '生成中…');
  const chip = canvas.querySelector<HTMLElement>('.aimd-image-generating[data-aimd-color-scheme]')!;
  expect(chip.querySelector('[data-generating-icon]')).not.toBeNull();
  const styles = getComputedStyle(chip);
  // Resolve token colors through the browser (e.g. hex to rgb) before comparing.
  const probe = chip.ownerDocument.createElement('span');
  chip.append(probe);
  try {
    for (const [token, property] of [
      ['--aimd-color-surface', 'background-color'],
      ['--aimd-color-border', 'border-top-color'],
      ['--aimd-color-surface-text', 'color'],
    ]) {
      const value = styles.getPropertyValue(token).trim();
      expect(value).not.toBe('');
      probe.style.color = value;
      expect(styles.getPropertyValue(property)).toBe(getComputedStyle(probe).color);
    }
  } finally {
    probe.remove();
  }
}

export function checkBuiltinChipSizes(canvas: HTMLElement) {
  checkGeneratingChip(canvas, 'Generating…', 2);
  const [plain, rich] = canvas.querySelectorAll('.aimd-image-generating');
  expect(rich).toHaveAttribute('data-aimd-color-scheme');
  expect(plain).not.toHaveAttribute('data-aimd-color-scheme');
  const plainIcon = plain.querySelector('svg')!.getBoundingClientRect();
  const richIcon = rich.querySelector('svg')!.getBoundingClientRect();
  expect(plainIcon.width).toBeGreaterThan(0);
  expect([richIcon.width, richIcon.height, rich.getBoundingClientRect().height]).toEqual([
    plainIcon.width,
    plainIcon.height,
    plain.getBoundingClientRect().height,
  ]);
}

export async function checkCompletedImage(canvas: HTMLElement) {
  await waitFor(
    () => {
      const image = within(canvas).getByRole<HTMLImageElement>('img', { name: 'Architecture sketch' });
      expect(image.getAttribute('src')).toBe('./placeholder-200x300.svg');
      expect(image.naturalWidth).toBeGreaterThan(0);
      expect(canvas.querySelector('.aimd-image-generating')).toBeNull();
    },
    { timeout: 10000 }
  );
}

export async function checkImageReplay({ canvasElement }: { canvasElement: HTMLElement }) {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Replay stream' }));
  checkGeneratingChip(canvasElement);
  await checkCompletedImage(canvasElement);
}
