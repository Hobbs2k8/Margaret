// Renders Margaret into build/icon.png (the app icon). Run with: npx electron scripts/make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

app.whenReady().then(async () => {
  const cfg = yaml.load(fs.readFileSync(path.join(__dirname, '..', 'story', 'story.yaml'), 'utf8'));
  const fur = cfg.character?.fur_color || '#c9562c';
  const letters = cfg.character?.bandana_letters || '#a81c30';
  const win = new BrowserWindow({ show: false, width: 300, height: 300, webPreferences: { offscreen: true } });
  await win.loadFile(path.join(__dirname, '..', 'src', 'index.html')).catch(() => {});
  const spriteSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'pixel.js'), 'utf8');
  const dataUrl = await win.webContents.executeJavaScript(`
    (function(){ ${spriteSrc};
      const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
      const g = c.getContext('2d');
      // rounded-square background
      g.beginPath(); g.roundRect(100, 100, 824, 824, 185);
      const grad = g.createLinearGradient(0, 100, 0, 924);
      grad.addColorStop(0, '#fff4e2'); grad.addColorStop(1, '#ffd9c2');
      g.fillStyle = grad; g.fill();
      const MP = window.MargaretPixel, P = MP.palette('${fur}', '${letters}');
      const grid = MP.build({ pose: 'sit', happy: 1 });
      const S = 19, ox = 512 - MP.GW * S / 2 + 40, oy = 512 - MP.GH * S / 2 + 10;
      for (let y = 0; y < MP.GH; y++) for (let x = 0; x < MP.GW; x++) {
        const k = grid[y * MP.GW + x]; if (!k) continue;
        g.fillStyle = P[k]; g.fillRect(ox + x * S, oy + y * S, S, S);
      }
      return c.toDataURL('image/png');
    })()`);
  fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('wrote build/icon.png');
  app.quit();
});
