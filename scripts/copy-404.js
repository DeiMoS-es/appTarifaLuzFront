'use strict';
// Post-build step: copy the prerendered /404 page to 404.html at the dist root.
// Vercel serves 404.html with a 404 status code for any unmatched path.
const { copyFileSync } = require('fs');
const src = 'dist/app-tarifa-luz-front/404/index.html';
const dest = 'dist/app-tarifa-luz-front/404.html';
copyFileSync(src, dest);
console.log(`Copied ${src} \u2192 ${dest}`);
