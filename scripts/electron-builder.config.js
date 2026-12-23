const { build } = require('../package.json');
const { bundleStartupData } = require('./bundle-startup-data');

const { sources, outputDirectory, bundlePaths } = bundleStartupData();

module.exports = {
  ...build,
  files: [
    ...build.files.filter(file => file !== 'index.html'),
    ...sources.map(source => `!${source}`),
    '!assets/ships/ship_preview/vendor/ccpwgl2_int.min.js',
    { from: outputDirectory, to: '.', filter: ['index.html', ...bundlePaths] }
  ]
};
