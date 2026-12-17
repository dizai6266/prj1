import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = process.cwd();

async function packSingleHtml(): Promise<void> {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8')) as { version?: string };
  const pkgVersion = pkg.version || '0.0.1';
  const assetsDir = path.join(ROOT, 'public/assets');
  const atlasPngPath = path.join(assetsDir, 'combat_atlas.png');
  const atlasJsonPath = path.join(assetsDir, 'combat_atlas.json');
  const fontTtfPath = path.join(assetsDir, 'fonts/naiwa-pixel-mini.ttf');
  const audioDir = path.join(assetsDir, 'audio');

  if (!fs.existsSync(atlasPngPath) || !fs.existsSync(atlasJsonPath)) {
    throw new Error('Missing combat_atlas assets. Run npm run art:build first.');
  }

  // 1. Bundle entry.web.ts as a single minified IIFE (zero ES-module CORS issues on file://!)
  const built = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/entries/entry.web.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2020',
    minify: true,
    legalComments: 'none'
  });
  const jsCode = built.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');

  // 2. Encode all binary assets as compact Base64 strings
  const atlasPngB64 = fs.readFileSync(atlasPngPath).toString('base64');
  const atlasJsonRaw = fs.readFileSync(atlasJsonPath, 'utf-8');
  const fontTtfB64 = fs.existsSync(fontTtfPath) ? fs.readFileSync(fontTtfPath).toString('base64') : '';

  const audioMap: Record<string, string> = {};
  if (fs.existsSync(audioDir)) {
    for (const file of fs.readdirSync(audioDir)) {
      if (file.endsWith('.mp3')) {
        audioMap[`./assets/audio/${file}`] = fs.readFileSync(path.join(audioDir, file)).toString('base64');
      }
    }
  }

  const scenesDir = path.join(assetsDir, 'scenes');
  const sceneUriMap: Record<string, string> = {};
  if (fs.existsSync(scenesDir)) {
    for (const file of fs.readdirSync(scenesDir)) {
      if (file.endsWith('.jpg') || file.endsWith('.jpeg')) {
        sceneUriMap[`assets/scenes/${file}`] =
          'data:image/jpeg;base64,' + fs.readFileSync(path.join(scenesDir, file)).toString('base64');
      }
    }
  }

  const fontFaceCss = fontTtfB64
    ? `@font-face {
        font-family: 'NaiwaPixel';
        src: url('data:font/ttf;base64,${fontTtfB64}') format('truetype');
        font-weight: 400;
        font-style: normal;
        font-display: block;
      }`
    : '';

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
    />
    <title>鼠鼠开炮 v${pkgVersion}</title>
    <style>
      ${fontFaceCss}
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
        -webkit-tap-highlight-color: transparent;
      }
      html,
      body {
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #0e0c16;
        display: flex;
        align-items: center;
        justify-content: center;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
      }
      #game-canvas {
        display: block;
        width: 100vw;
        height: 100dvh;
        touch-action: none;
        image-rendering: pixelated;
        image-rendering: crisp-edges;
      }
      @media (min-width: 541px) {
        #game-canvas {
          height: min(96dvh, 920px);
          width: auto;
          aspect-ratio: 9 / 16.5;
          border-radius: 18px;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.72), 0 0 0 3px #28233c;
        }
      }
    </style>
  </head>
  <body>
    <canvas id="game-canvas" tabindex="0"></canvas>
    <script>
      (function () {
        var ATLAS_DATA_URI = "data:image/png;base64,${atlasPngB64}";
        var ATLAS_JSON = ${atlasJsonRaw};
        var AUDIO_B64 = ${JSON.stringify(audioMap)};
        var SCENE_DATA_URIS = ${JSON.stringify(sceneUriMap)};

        function b64ToBytes(b64) {
          var bin = atob(b64);
          var len = bin.length;
          var bytes = new Uint8Array(len);
          for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
          return bytes;
        }

        // Intercept Image.src for offline file:// combat_atlas.png & painted scenes/*.jpg
        var desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
        if (desc && desc.set) {
          var origSet = desc.set;
          Object.defineProperty(HTMLImageElement.prototype, "src", {
            configurable: true,
            enumerable: desc.enumerable,
            get: desc.get,
            set: function (val) {
              if (typeof val === "string") {
                if (val.indexOf("combat_atlas.png") !== -1) {
                  origSet.call(this, ATLAS_DATA_URI);
                  return;
                }
                for (var sk in SCENE_DATA_URIS) {
                  if (val.indexOf(sk) !== -1) {
                    origSet.call(this, SCENE_DATA_URIS[sk]);
                    return;
                  }
                }
              }
              origSet.call(this, val);
            }
          });
        }

        // Intercept fetch() for offline file:// JSON & MP3 assets
        var origFetch = window.fetch ? window.fetch.bind(window) : null;
        window.fetch = function (input, init) {
          var url = typeof input === "string" ? input : input && input.url ? input.url : "";
          if (url.indexOf("combat_atlas.json") !== -1) {
            return Promise.resolve(
              new Response(JSON.stringify(ATLAS_JSON), {
                status: 200,
                headers: { "Content-Type": "application/json" }
              })
            );
          }
          for (var key in AUDIO_B64) {
            if (url.indexOf(key.replace("./", "")) !== -1) {
              var bytes = b64ToBytes(AUDIO_B64[key]);
              return Promise.resolve(
                new Response(bytes.buffer, {
                  status: 200,
                  headers: { "Content-Type": "audio/mpeg" }
                })
              );
            }
          }
          if (origFetch) return origFetch(input, init);
          return Promise.reject(new Error("Offline fetch blocked: " + url));
        };
      })();
    </script>
    <script>${jsCode}</script>
  </body>
</html>
`;

  const outDir = path.join(ROOT, 'dist/html');
  fs.mkdirSync(outDir, { recursive: true });
  const distHtml = path.join(outDir, 'index.html');
  fs.writeFileSync(distHtml, html, 'utf-8');

  const releaseHtml = path.resolve(ROOT, `../鼠鼠开炮-v${pkgVersion}.html`);
  fs.writeFileSync(releaseHtml, html, 'utf-8');

  const kb = (Buffer.byteLength(html, 'utf-8') / 1024).toFixed(1);
  console.log(`[pack-html] Built standalone single-file HTML (${kb} KB):`);
  console.log(`  -> ${distHtml}`);
  console.log(`  -> ${releaseHtml}`);
}

packSingleHtml().catch((err) => {
  console.error(err);
  process.exit(1);
});
