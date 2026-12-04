const fs = require('fs');
const path = require('path');

const projectRoot = path.join(__dirname, '..');
const chartSource = path.join(projectRoot, 'node_modules', 'chart.js');
const publicVendor = path.join(projectRoot, 'public', 'vendor');

fs.mkdirSync(publicVendor, { recursive: true });
fs.copyFileSync(
  path.join(chartSource, 'dist', 'chart.umd.js'),
  path.join(publicVendor, 'chart.umd.js')
);
fs.copyFileSync(
  path.join(chartSource, 'LICENSE.md'),
  path.join(publicVendor, 'CHARTJS-LICENSE.md')
);
