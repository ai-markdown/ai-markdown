// Print elements for the two new illustrations. Fixed seed for repeatable captures.
let seed = 272;
const unit = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const r = (n) => Math.round(n * 100) / 100;
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const svg = (box, children, aspect = 'xMidYMid meet') =>
  '<svg aria-hidden="true" viewBox="' + box + '" preserveAspectRatio="' + aspect + '">' + children + '</svg>';
function phaseStrip() {
  const texture = repeat(
    38,
    () =>
      '<circle cx="' +
      r(unit() * 46 - 23) +
      '" cy="' +
      r(unit() * 46 - 23) +
      '" r="' +
      r(0.45 + unit() ** 2 * 3.4) +
      '" fill="#556732" fill-opacity=".16" stroke="#52602e" stroke-width=".35" stroke-opacity=".3"/>'
  );
  const defs =
    '<defs><pattern id="intaglio" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(31)"><path stroke="#fbfaf1" stroke-width=".62" d="M0 0V2"/></pattern><clipPath id="circle-edge"><circle r="22"/></clipPath><g id="basalt">' +
    texture +
    '</g></defs>';
  const phases = repeat(9, (i) => {
    const scale = [0.56, 0.69, 0.83, 0.92, 1.11, 0.92, 0.83, 0.69, 0.56][i];
    const a = Math.cos((Math.PI * i) / 4);
    const x = r(Math.abs(a) * 22);
    const half = a < 0 ? '0' : '1';
    const light =
      i === 4
        ? '<circle r="22"/>'
        : i === 0 || i === 8
          ? ''
          : '<path d="M0 -22 A22 22 0 0 1 0 22 ' +
            (x === 0 ? 'L0 -22' : 'A' + x + ' 22 0 0 ' + (half === '1' ? 0 : 1) + ' 0 -22') +
            'Z"/>';
    return (
      '<g transform="translate(' +
      (22 + i * 59) +
      ' 42) scale(' +
      scale +
      ')"><g class="phase"><circle r="22" fill="#344323"/><g fill="#e9e9c5" transform="scale(' +
      (i > 4 ? -1 : 1) +
      ' 1)">' +
      light +
      '</g><g clip-path="url(#circle-edge)"><use href="#basalt"/><circle r="22" fill="url(#intaglio)" opacity=".58"/></g><circle r="22" stroke="#4c5c34" stroke-width=".85"/>' +
      (i === 4 ? '<circle r="26" stroke="#7b8a57" stroke-width=".75" stroke-dasharray="1 2"/>' : '') +
      '</g></g>'
    );
  });
  return svg(
    '0 0 516 84',
    defs +
      '<path d="M1 42H515" stroke="#a2ac85" stroke-width=".8" stroke-dasharray="1 4"/>' +
      '<path class="lunar-path" pathLength="1" d="M22 42H494" stroke="#738552" stroke-width="1.2" stroke-dasharray="1" stroke-dashoffset="1"/>' +
      phases
  );
}
function plateSky() {
  const stars = repeat(178, (i) => {
    let x = r(unit() * 1600),
      y = r(unit() * 780);
    return i % 13
      ? '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="' +
          r(0.4 + unit() * 1.25) +
          '" opacity="' +
          r(0.22 + unit() * 0.55) +
          '"/>'
      : '<path transform="translate(' + x + ' ' + y + ')" d="M0 -6Q.4 0 5 0Q.4 0 0 6Q-.4 0 -5 0Q-.4 0 0 -6"/>';
  });
  const arcs = [327, 344, 365, 431, 437, 499, 565]
    .map(
      (radius, i) =>
        '<circle r="' +
        radius +
        '" opacity="' +
        (i % 3 ? 0.34 : 0.54) +
        '" ' +
        (i % 3 === 2 ? 'stroke-dasharray="1 7" stroke-width="1.6"' : '') +
        '/>'
    )
    .join('');
  const marks = repeat(
    144,
    (i) => '<path d="M0 431v-' + (i % 6 === 0 ? 17 : 7) + '" transform="rotate(' + i * 2.5 + ')"/>'
  );
  return svg(
    '0 0 1600 780',
    '<g fill="#e4e5ba">' +
      stars +
      '</g><g transform="translate(1125 408) rotate(-28)" fill="none" stroke="#bfc995" stroke-width=".9">' +
      arcs +
      '<g opacity=".38">' +
      marks +
      '</g><ellipse rx="820" ry="218" opacity=".4"/><circle cx="-431" r="5" fill="#b4bf8d"/><circle cx="493" cy="76" r="6" fill="#dadfbc"/><circle cx="493" cy="76" r="13"/><path d="M-760 0H740M0-688V620" opacity=".2"/></g>',
    'xMidYMid slice'
  );
}
function ridges() {
  const paths = [
    [104, 124, 42, 116, 127, 58, 77, 110, 128, 66, 94, 103, 122, 49, 126, 94, 64],
    [148, 85, 131, 164, 88, 116, 146, 108, 175, 141, 103, 128, 158, 96, 111, 100, 133],
    [100, 143, 188, 140, 197, 152, 119, 141, 180, 170, 189, 144, 174, 152, 105, 165, 143],
    [155, 216, 158, 192, 218, 175, 191, 216, 199, 140, 155, 204, 186, 133, 159, 125, 179],
    [204, 172, 187, 207, 241, 192, 212, 149, 184, 213, 226, 183, 157, 208, 165, 201, 229],
  ];
  const shades = ['#ced4ae', '#a6b17c', '#84935d', '#5b713b', '#394d26'];
  let hills = paths
    .map((ys, i) => {
      const curve = (t) => {
        const arr = ys.map((y, j) => y + (342 - y + 48 * Math.sin(j * 1.7 + i)) * t);
        let line = 'M-12 ' + r(arr[0]);
        for (let j = 0; j < 16; j++)
          line +=
            ' C' +
            [
              j * 102 + 34,
              r(arr[j] + (arr[j + 1] - (arr[j - 1] ?? arr[j])) * 0.14),
              j * 102 + 58,
              r(arr[j + 1] - ((arr[j + 2] ?? arr[j + 1]) - arr[j]) * 0.14),
              j * 102 + 90,
              r(arr[j + 1]),
            ].join(' ');
        return line;
      };
      const top = curve(0);
      return (
        '<g class="ridge"><path d="' +
        top +
        'V350H-12Z" fill="' +
        shades[i] +
        '"/>' +
        repeat(
          56,
          (j) =>
            '<path d="' +
            curve((j / 56) ** 1.22 * 0.89) +
            '" fill="none" stroke="' +
            (j % 4 === 1 ? '#273217' : '#fffdd9') +
            '" opacity="' +
            r(0.2 + unit() * 0.38) +
            '" stroke-width="' +
            r(0.49 + unit() * 1.16) +
            '"/>'
        ) +
        '</g>'
      );
    })
    .join('');
  const letters = [
    ['文', 192, 115],
    ['#', 395, 155],
    ['あ', 686, 106],
    ['한', 1080, 103],
    ['Ω', 1386, 124],
    ['*', 1510, 90],
  ]
    .map(
      ([c, x, y]) =>
        '<text x="' +
        x +
        '" y="' +
        y +
        '" fill="#506433" font-size="19" font-family="serif" text-anchor="middle">' +
        c +
        '</text>'
    )
    .join('');
  return svg(
    '0 0 1600 263',
    '<circle cx="800" cy="109" r="61" fill="#e6d6a6"/><circle cx="800" cy="109" r="72" fill="none" stroke="#cec398" stroke-dasharray="1 5"/>' +
      hills +
      letters,
    'xMidYMax slice'
  );
}

export const sky = plateSky();
export const phases = phaseStrip();
export const landscape = ridges();
