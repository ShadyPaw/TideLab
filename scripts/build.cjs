const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const source = name => path.join(root, 'src', name);
const readSource = name => fs.readFileSync(source(name), 'utf8').trimEnd();
const backdrop = fs.readFileSync(source('assets/candy-lab-backdrop.jpg')).toString('base64');
const motion = execFileSync(process.execPath, [path.join(__dirname, 'bake-motion.cjs')], {encoding:'utf8'});

const html = readSource('stage.html')
  .replace('/* BACKDROP */', () => `url("data:image/jpeg;base64,${backdrop}")`)
  .replace('/* MODEL */', () => readSource('core.js'))
  .replace('/* PRESETS */', () => motion)
  .replace('/* LIQUID */', () => readSource('liquid.js'))
  .replace('/* GAME */', () => readSource('game.js'));

fs.writeFileSync(path.join(root, 'index.html'), `${html}\n`);
console.log('Built index.html');
