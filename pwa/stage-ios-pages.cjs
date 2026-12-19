'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Publish only this allowlist to a separate trial site, never the source checkout.
const files = [
  'index.html', 'explapp-reminders.js', 'explapp-reminders.css', 'manifest.json', 'icon.svg', 'apple-touch-icon.png', 'theme.css',
  'reader-ios.v1.css', 'explapp-base.v1.css', 'explapp-ui.v1.mjs',
  'pdf-shelf.js', 'reader-notebook.js', 'inline-highlight.js', 'sw.js',
  'vendor/pdf/pdf.min.mjs', 'vendor/pdf/pdf.worker.min.mjs', 'vendor/pdf/LICENSE'
];
function stage(destination) {
  if (!destination) throw Error('Usage: node pwa/stage-ios-pages.cjs <new-output-directory>');
  const source = fs.realpathSync(__dirname);
  const repo = path.dirname(source);
  const target = path.resolve(destination);
  const parent = fs.realpathSync(path.dirname(target));
  const output = path.join(parent, path.basename(target));
  if (output === repo || output.startsWith(repo + path.sep)) {
    throw Error('Output must be outside the checkout.');
  }
  for (const name of files) {
    const input = path.join(source, name);
    if (fs.realpathSync(input) !== input || !fs.statSync(input).isFile()) {
      throw Error('Not a regular checkout asset: ' + name);
    }
  }
  try { fs.mkdirSync(output); }
  catch (error) {
    if (error.code === 'EEXIST') throw Error('Output already exists; choose a new directory.');
    throw error;
  }
  try {
    for (const name of files) {
      const targetFile = path.join(output, name);
      fs.mkdirSync(path.dirname(targetFile), {recursive: true});
      fs.copyFileSync(path.join(source, name), targetFile, fs.constants.COPYFILE_EXCL);
    }
    fs.writeFileSync(path.join(output, '.nojekyll'), '', {flag: 'wx'});
  } catch (error) {
    fs.rmSync(output, {recursive: true, force: true});
    throw error;
  }
  return output;
}
try { console.log(stage(process.argv[2])); }
catch (error) { console.error(error.message); process.exitCode = 1; }
