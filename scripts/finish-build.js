// After electron-builder: ad-hoc sign the app (required for Apple Silicon to run it
// at all) and zip it up for sending to her Mac.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const dir = fs.readdirSync(dist).find((d) => d.startsWith('mac') && fs.existsSync(path.join(dist, d, 'Margaret.app')));
if (!dir) {
  console.error('Could not find Margaret.app in dist/'); process.exit(1);
}
const appPath = path.join(dist, dir, 'Margaret.app');

console.log('Signing (ad-hoc)…', appPath);
execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
execFileSync('codesign', ['--verify', '--deep', appPath], { stdio: 'inherit' });

const zip = path.join(dist, 'Margaret.zip');
if (fs.existsSync(zip)) fs.unlinkSync(zip);
// The zip opens to a folder with the app and the instructions side by side.
const pack = path.join(dist, 'pack'), folder = path.join(pack, 'Margaret');
fs.rmSync(pack, { recursive: true, force: true });
fs.mkdirSync(folder, { recursive: true });
execFileSync('ditto', [appPath, path.join(folder, 'Margaret.app')], { stdio: 'inherit' });
fs.copyFileSync(path.join(__dirname, '..', 'instructions.readme.txt'), path.join(folder, 'instructions.readme.txt'));
// No extended attributes: otherwise the zip gets hidden "._" files that end up inside the
// app when it's unzipped by double-clicking, and break its signature ("Margaret is damaged").
execFileSync('ditto', ['-c', '-k', '--norsrc', '--noextattr', '--noqtn', '--noacl', '--keepParent', folder, zip], { stdio: 'inherit' });
// Check it the strict way: plain unzip, no stray files, valid signature.
const check = path.join(dist, 'check');
fs.rmSync(check, { recursive: true, force: true });
fs.mkdirSync(check);
execFileSync('unzip', ['-q', zip, '-d', check], { stdio: 'inherit' });
const stray = execFileSync('find', [check, '-name', '._*']).toString().trim();
if (stray) {
  console.error('Zip has stray ._ files:\n' + stray); process.exit(1);
}
execFileSync('codesign', ['--verify', '--deep', '--strict', path.join(check, 'Margaret', 'Margaret.app')], { stdio: 'inherit' });
fs.rmSync(check, { recursive: true, force: true });
fs.rmSync(pack, { recursive: true, force: true });
console.log('\n✅ Done!');
console.log('   App: ', appPath);
console.log('   Zip: ', zip, '  ← send this one to her Mac');
