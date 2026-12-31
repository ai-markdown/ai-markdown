// Four equal paths leave the cache for every one in the earlier sample.
const rng = (i) => Math.abs(Math.sin(i * 128.13));
const parts = [];
for (let i = 0; i < 204; i++) {
  const x = 30 + 410 * rng(i * 14),
    y = 270 * rng(i);
  parts.push(
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i % 14 === 0 ? 1.5 : 0.54}" fill="#e3e7b5" opacity=".55"/>`
  );
}
parts.push(
  '<defs><pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0V4" stroke="#ddda9c" stroke-width="2"/></pattern></defs><circle cx="298" cy="109" r="75" stroke="#dbdfa4" stroke-width=".65" stroke-dasharray="1 5"/><circle cx="298" cy="109" r="61" fill="url(#hatch)"/>'
);
for (let i = 0; i < 4; i++) {
  const y = 190 - i * 36;
  for (let j = 0; j < 15; j++) {
    const d = j * 2.3;
    parts.push(
      `<path d="M0 ${240 + d} C150 ${240 + d / 3} 135 ${y + 8 + d} 214 ${y + d} S329 ${y - 24 + d / 1.8} 420 ${y - 80 + d * 0.66}" stroke="${j === 0 ? '#fffdcd' : '#c6d78d'}" opacity="${1 - i * 0.105 - j * 0.024}" stroke-width="${j % 5 === 0 ? 1 : 0.64}"/>`
    );
  }
  parts.push(`<circle cx="214" cy="${y}" r="3.3" fill="#faffc7"/>`);
}
export const engraving =
  '<svg viewBox="0 0 420 270" preserveAspectRatio="xMaxYMax meet" fill="none">' + parts.join('') + '</svg>';
