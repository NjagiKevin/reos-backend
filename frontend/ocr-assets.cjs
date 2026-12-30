const fs = require('node:fs');
fs.mkdirSync('public/ocr', { recursive: true });
const copy = (file, name) => fs.copyFileSync('node_modules/' + file, 'public/ocr/' + name);
copy('tesseract.js/dist/worker.min.js', 'worker.min.js');
copy('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz');
for (const name of fs.readdirSync('node_modules/tesseract.js-core')) {
  if (name.endsWith('-lstm.wasm.js')) copy('tesseract.js-core/' + name, name);
}
