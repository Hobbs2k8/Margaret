// Your own story lives in story/ (ignored by git, so it stays private).
// The first time you run anything, start it off with a copy of story.example/.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..'), example = path.join(root, 'story.example');
const story = path.join(root, 'story'), readme = path.join(root, 'instructions.readme.txt');
if (!fs.existsSync(path.join(story, 'story.yaml'))) {
  fs.cpSync(example, story, { recursive: true, filter: (f) => path.basename(f) !== 'instructions.readme.txt' });
  console.log('Created story/ from story.example/. Edit story/story.yaml to make it yours.');
}
if (!fs.existsSync(readme)) fs.copyFileSync(path.join(example, 'instructions.readme.txt'), readme);
