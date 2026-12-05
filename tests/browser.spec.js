import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';

const url = new URL('../pixel_clash_2d.html', import.meta.url);

async function chromium(t) {
  const profile = await mkdtemp(join(tmpdir(), 'pixel-clash-browser-'));
  const process = spawn(globalThis.process.env.CHROMIUM_BIN || 'chromium', [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
    '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const closed = new Promise((resolve, reject) => {
    process.once('error', reject);
    process.once('exit', resolve);
  });
  // The startup loop surfaces launch errors. The handler also covers errors during shutdown.
  closed.catch(() => {});
  let stderr = '';
  process.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-10000); });
  t.after(async () => {
    process.kill();
    await closed.catch(() => {});
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  });

  let port;
  for (let i = 0; i < 100 && !port; i++) {
    port = await readFile(join(profile, 'DevToolsActivePort'), 'utf8')
      .then(content => content.split('\n')[0], () => null);
    if (!port) {
      if (process.exitCode !== null) throw new Error(stderr);
      await Promise.race([wait(50), closed]);
    }
  }
  assert.ok(port, 'Chromium did not expose DevTools: ' + stderr);
  const targets = await fetch('http://localhost:' + port + '/json/list').then(response => response.json());
  const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  t.after(() => socket.close());

  let serial = 0;
  const pending = new Map();
  const messages = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    } else {
      messages.push(message);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++serial;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error(method + ' timed out'));
    }, 10000);
    pending.set(id, (message) => {
      clearTimeout(timeout);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });

  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable', 'Log.enable'].map(method => send(method)));
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 850, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    (() => {
      let frame;
      let now = 0;
      window.requestAnimationFrame = fn => { frame = fn; return 1; };
      performance.now = () => now;
      window.advance = (ticks = 1) => {
        while (ticks > 0) {
          const batch = Math.min(15, ticks);
          now += batch * (1000 / 60);
          frame(now);
          ticks -= batch;
        }
      };
      window.press = (code, type = 'keydown', repeat = false) => {
        const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, repeat });
        return !dispatchEvent(event);
      };
      window.tap = code => { press(code); press(code, 'keyup'); };
      window.click = id => document.getElementById(id).click();
      window.select = (id, value) => {
        const element = document.getElementById(id);
        element.value = value;
        element.dispatchEvent(new Event('change', { bubbles: true }));
      };
      const copy = document.createElement('canvas');
      copy.width = 960;
      copy.height = 540;
      const capture = copy.getContext('2d', { willReadFrequently: true });
      const readPixels = (x, y, width, height) => {
        capture.drawImage(document.getElementById('arena'), 0, 0);
        return capture.getImageData(x, y, width, height);
      };
      window.bounds = () => {
        const { data, width } = readPixels(0, 40, 960, 416);
        const marks = [[], []];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] === 105 && data[i+1] === 255 && data[i+2] === 189) {
            const x = (i / 4) % width;
            marks[Number(x >= 480)].push([x, Math.floor(i / 4 / width) + 40]);
          }
        }
        return marks.map(points => points.length
          ? [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1]))] : null);
      };
      window.pixel = (x,y) => Array.from(readPixels(x, y, 1, 1).data);
    })();
  ` });
  let entry = url.href;
  let navigation = await send('Page.navigate', { url: entry });
  let localServer;
  if (navigation.errorText === 'net::ERR_BLOCKED_BY_ADMINISTRATOR') {
    t.diagnostic('Managed Chromium restricts file URLs. Serving the unchanged bundle on loopback, then switching offline.');
    const html = await readFile(url);
    localServer = createServer((request, response) => {
      if (request.url !== '/pixel_clash_2d.html') {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    });
    localServer.listen(0, '127.0.0.1');
    await once(localServer, 'listening');
    t.after(() => localServer.close());
    entry = 'http://127.0.0.1:' + localServer.address().port + '/pixel_clash_2d.html';
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    messages.length = 0;
    navigation = await send('Page.navigate', { url: entry });
  }
  assert.equal(navigation.errorText, undefined);

  const evaluate = async (source) => {
    const result = await send('Runtime.evaluate', {
      expression: source, returnByValue: true, awaitPromise: true, userGesture: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  for (let i = 0; i < 40; i++) {
    if (await evaluate('Boolean(document.getElementById("one-player"))')) break;
    await wait(50);
  }
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await evaluate('advance()');
  return { entry, send, evaluate, messages };
}

test('standalone game in offline Chromium', { timeout: 60000 }, async (t) => {
  const { entry, send, evaluate, messages } = await chromium(t);
  await t.test('launches without network, previews all stages and fighters, and lays out on narrow screens', async () => {
    assert.deepEqual(await evaluate('[location.protocol, navigator.onLine, arena.width, arena.height, getComputedStyle(arena).imageRendering]'),
      [new URL(entry).protocol, false, 960, 540, 'pixelated']);
    await evaluate('click("one-player")');
    assert.deepEqual(await evaluate('Array.from(document.querySelector("#difficulty").options, option => option.value)'),
      ['Easy', 'Normal', 'Hard']);
    assert.deepEqual(await evaluate('Array.from(document.querySelector("#player-one").options, option => option.value)'),
      ['KAI', 'PYRO', 'GLACIA', 'KAZE']);
    const colors = [];
    for (const stage of ['Dojo Courtyard', 'Sunset Rooftop', 'Ice Cavern']) {
      const stageName = JSON.stringify(stage);
      colors.push(await evaluate(`select("stage", ${stageName}); advance(); pixel(20, 20)`));
      assert.equal(await evaluate('document.getElementById("stage-name").textContent'), stage);
    }
    assert.equal(new Set(colors.map(color => color.join(','))).size, 3);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 750, deviceScaleFactor: 1, mobile: false });
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 850, deviceScaleFactor: 1, mobile: false });
  });

  await t.test('runs Easy, Normal and Hard AI and resets correctly when leaving a match', async () => {
    for (const difficulty of ['Easy', 'Normal', 'Hard']) {
      await evaluate(`select("difficulty", "${difficulty}"); select("player-two", "GLACIA"); click("start"); advance(16)`);
      assert.match(await evaluate('document.querySelector("#menu").textContent'), new RegExp(difficulty));
      if (await evaluate('document.querySelector("#debug").getAttribute("aria-pressed")') === 'false') {
        await evaluate('click("debug"); advance()');
      }
      const [, opponent] = await evaluate('bounds()');
      assert.ok(opponent && opponent[0] < 610, 'CPU moved toward P1');
      assert.equal(await evaluate('tap("Escape"); document.querySelector("#announcement").textContent'), 'Paused');
      await evaluate('click("quit"); click("one-player")');
    }
    await evaluate('click("back")');
  });

  await t.test('handles simultaneous local controls, every alias, blur, and utility buttons and keys', async () => {
    await evaluate('click("two-player"); click("start"); advance()');
    assert.match(await evaluate('document.querySelector("#menu").textContent'), /Local 2P/);
    const codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'ArrowUp',
      'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyI', 'KeyO', 'KeyP', 'Numpad1', 'Numpad2', 'Numpad3'];
    assert.deepEqual(await evaluate(JSON.stringify(codes) + '.map(code => { tap(code); return press(code, "keydown", true); })'),
      Array(codes.length).fill(true));
    await evaluate('dispatchEvent(new Event("blur")); advance()');
    const before = await evaluate('bounds()');
    const moving = await evaluate('press("KeyD"); press("ArrowLeft"); advance(12); bounds()');
    assert.ok(moving[0][0] > before[0][0] && moving[1][0] < before[1][0]);
    const stopped = await evaluate('dispatchEvent(new Event("blur")); advance(12); bounds()');
    assert.deepEqual(stopped, moving);
    const jump = await evaluate('tap("KeyW"); tap("ArrowUp"); advance(8); bounds()');
    assert.ok(jump[0][1] < stopped[0][1] && jump[1][1] < stopped[1][1]);
    assert.equal(await evaluate('click("pause"); document.querySelector("#pause").textContent'), 'Resume');
    assert.deepEqual(await evaluate('advance(90); bounds()'), jump);
    assert.equal(await evaluate('click("resume"); document.querySelector("#pause").textContent'), 'Pause');
    assert.equal(await evaluate('tap("KeyM"); document.querySelector("#mute").textContent'), 'SFX off');
    assert.equal(await evaluate('click("mute"); document.querySelector("#mute").textContent'), 'SFX on');
    assert.equal(await evaluate('tap("F1"); document.querySelector("#debug").getAttribute("aria-pressed")'), 'false');
    assert.equal(await evaluate('tap("Backquote"); document.querySelector("#debug").getAttribute("aria-pressed")'), 'true');
    await evaluate('tap("Escape"); click("quit")');
  });

  await t.test('plays complete matches and uses Rematch, Character Select, and Main Menu', async () => {
    await evaluate('click("two-player"); select("player-one", "KAI"); click("start")');
    // Approach P2, then use timed jabs with both inputs going through the browser's key handlers.
    const winMatch = `
      for (let round = 0; round < 2; round++) {
        press("KeyD");
        advance(75);
        press("KeyD", "keyup");
        for (let attack = 0; attack < 40 && !document.querySelector("#next-round,#rematch"); attack++) {
          press("KeyD");
          tap("KeyF");
          advance(22);
          press("KeyD", "keyup");
          advance(1);
        }
        if (round === 0) click("next-round");
      }
      document.querySelector("#announcement").textContent
    `;
    assert.equal(await evaluate(winMatch), 'KAI wins');
    await evaluate('click("rematch")');
    assert.equal(await evaluate('document.querySelector(".match-score").textContent'), '0 — 0');
    assert.equal(await evaluate(winMatch), 'KAI wins');
    await evaluate('click("reselect")');
    assert.equal(await evaluate('document.querySelector("#player-one").value'), 'KAI');
    await evaluate('click("start")');
    assert.equal(await evaluate(winMatch), 'KAI wins');
    await evaluate('click("main-menu")');
    assert.equal(await evaluate('Boolean(document.querySelector("#two-player"))'), true);
  });

  await t.test('completes a 1P match through automatic round advancement', async () => {
    const result = await evaluate(`
      click("one-player");
      select("difficulty", "Easy");
      click("start");
      for (let batch = 0; batch < 110 && !document.querySelector("#rematch"); batch++) advance(120);
      [document.querySelector("#announcement").textContent, document.querySelector(".match-score").textContent]
    `);
    assert.deepEqual(result, ['GLACIA wins', '0 — 2']);
    await evaluate('click("main-menu")');
  });

  const diagnostics = messages.filter(message => message.method === 'Runtime.exceptionThrown'
    || (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(message.params.type))
    || (message.method === 'Log.entryAdded' && ['warning', 'error'].includes(message.params.entry.level)));
  assert.deepEqual(diagnostics, []);
  const network = messages.filter(message => message.method === 'Network.requestWillBeSent')
    .map(message => message.params.request.url).filter(request => request !== entry && /^(https?|wss?):/.test(request));
  assert.deepEqual(network, []);
});
