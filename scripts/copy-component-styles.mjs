import { build } from 'esbuild';
// Inline the shared chip so the published standalone rich stylesheet works via <link>.
await build({ entryPoints: ['../core/styles/components.css'], bundle: true, outfile: 'dist/components/styles.css' });
