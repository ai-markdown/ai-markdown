import { expect, waitFor } from 'storybook/test';

/** Exercise the same four-column Markdown sample under each adapter's real stylesheet. */
export async function checkTableAlignment(canvas: HTMLElement) {
  await waitFor(() => expect(canvas.querySelectorAll('th')).toHaveLength(4));
  expect(canvas.querySelectorAll('tbody tr')).toHaveLength(3);
  for (const row of canvas.querySelectorAll('tr')) {
    const cells = Array.from(row.cells);
    expect(cells.map((cell) => cell.style.textAlign)).toEqual(['left', 'center', 'right', '']);
    expect(cells.slice(0, 3).map((cell) => getComputedStyle(cell).textAlign)).toEqual(['left', 'center', 'right']);
  }
  expect(canvas.querySelector('tbody tr:last-child td')?.textContent).toBe('');
}
