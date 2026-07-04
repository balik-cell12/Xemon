// ==UserScript==
// @name         NoobMonkey
// @version      4.2
// @author       kutsalbalik
// @connect      pixelplanet.fun
// @description  Do not use bot
// @match        *://pixelplanet.fun/*
// @match        *://pixuniverse.fun/*
// @icon         https://files.catbox.moe/1zs9wc.png
// @grant        none
// ==/UserScript==
(function() {
    'use strict';

    let ws = null;
    let isRunning = false;
    let currentX = 0, currentY = 0;
    let color_id = 0;
    let imageData = null;
    let chunkQueue = [];
    const CHUNK_SIZE = 3;
    const palette = {
  2:[255,255,255],3:[228,228,228],4:[196,196,196],5:[136,136,136],
  6:[78,78,78],7:[0,0,0],8:[244,179,174],9:[255,167,209],10:[255,84,178],
  11:[255,101,101],12:[229,0,0],13:[154,0,0],14:[254,164,96],15:[229,149,0],
  16:[160,106,66],17:[96,64,40],18:[245,223,176],19:[255,248,137],20:[229,217,0],
  21:[148,224,68],22:[2,190,1],23:[104,131,56],24:[0,101,19],25:[202,227,255],
  26:[0,211,221],27:[0,131,199],28:[0,0,234],29:[25,25,115],30:[207,110,228],31:[130,0,128]
}

function nearestColorId(r,g,b){
  let bestId=null
  let bestDist=Infinity
  for(const id in palette){
    const [pr,pg,pb]=palette[id]
    const d=(r-pr)**2+(g-pg)**2+(b-pb)**2
    if(d<bestDist){
      bestDist=d
      bestId=parseInt(id)
    }
  }
  return bestId
}

    function createUI() {
        const panel = document.createElement('div');
        panel.style.position = 'fixed';
        panel.style.bottom = '20px';
        panel.style.right = '20px';
        panel.style.width= '40%';
        panel.style.background = '#000000BF';
        panel.style.color = '#00AAFF';
        panel.style.padding = '10px';
        panel.style.zIndex = 2;
        panel.style.borderRadius = '0px';
        panel.innerHTML = `
            <div><strong>NoobMonkey</strong></div>
            <hr style="border-color:#00AAFF; margin: 3px 0px 3px 0px;">
            <div>X: <input id="pxBotX" type="number" placeholder="x coord" style="width:40%"></div>
            <div>Y: <input id="pxBotY" type="number" placeholder="y coord" style="width:40%"></div>
            <button id="filebutton">load img</button><br>
            <button id="pxBotStart">start</button>
            <button id="pxBotStop">stop</button>
            <input id="fileinput" type="file" accept="image/*" style="display:none">
            <div id="pxBotStatus">idk</div>
        `;
        document.body.appendChild(panel);

        document.getElementById('pxBotStart').onclick = () => {
            currentX = parseInt(document.getElementById('pxBotX').value, 10);
            currentY = parseInt(document.getElementById('pxBotY').value, 10);
            if (isNaN(currentX) || isNaN(currentY)) return;

          // test için ekledim ya :(
           if (isPPF && currentY <= 14450) {
              console.log('Outside of Antarctica, your own risk.');
              return;
            }

            isRunning = true;
            connectWebSocket();
        };

        document.getElementById('pxBotStop').onclick = () => {
            isRunning = false;
            document.getElementById('pxBotStatus').innerText = 'stopped';
        };

        document.getElementById('filebutton').onclick = () => {
            document.getElementById('fileinput').click();
        };

        document.getElementById('fileinput').onchange = e => {
            if (e.target.files.length > 0) {
                handleFile(e.target.files[0]);
            }
        };
    }

    createUI();

    const isPPF = location.hostname === "pixelplanet.fun";
    const PLACE_PIXEL_OP = isPPF ? 0x91 : 0xC2;
    const REG_CANVAS_OP = 0xA0;
    const REG_CHUNK_OP = 0xA1;
    const PIXEL_RETURN_OP = 0xC3;
    const zero = 0;
    let canvas = 0;

    function worldToChunkAndLocal(x, y) {
        let nx = x + 32768;
        let ny = y + 32768;
        let chunkX = Math.floor(nx / 256);
        let chunkY = Math.floor(ny / 256);
        let localX = nx % 256;
        let localY = ny % 256;
        return { chunkX, chunkY, localX, localY };
    }

    function buildPlacePacket(x, y) {
        const { chunkX, chunkY, localX, localY } = worldToChunkAndLocal(x, y);
        return new Uint8Array([
            PLACE_PIXEL_OP,
            chunkX & 0xFF,
            chunkY & 0xFF,
            zero & 0xFF,
            localY & 0xFF,
            localX & 0xFF,
            color_id & 0xFF
        ]);
    }

    function registerCanvas() {
        let buf = new Uint8Array([REG_CANVAS_OP, canvas]);
        ws.send(buf.buffer);
    }

    function registerChunk(x, y) {
        const { chunkX, chunkY } = worldToChunkAndLocal(x, y);
        let chunkid = (chunkX & 0xFF) | ((chunkY & 0xFF) << 8);
        let buf = new Uint8Array([REG_CHUNK_OP, chunkid & 0xFF, (chunkid >> 8) & 0xFF]);
        ws.send(buf.buffer);
    }

    function connectWebSocket() {
        ws = new WebSocket(`wss://${location.hostname}/ws`);
        ws.binaryType = 'arraybuffer';

        ws.onopen = () => {
            registerCanvas();
            registerChunk(currentX, currentY);
            if (isRunning && chunkQueue.length > 0) drawNextChunk();
        };

        ws.onmessage = (event) => {
    const view = new DataView(event.data);
    const opcode = view.getUint8(0);

    if (opcode === PIXEL_RETURN_OP) {
        const retCode = view.getUint8(1);

        switch(retCode) {
            case 0:
                console.log('Placed');
                document.getElementById('pxBotStatus').innerText = 'Placed';
                break;
            case 6:
                console.log('Need login');
                document.getElementById('pxBotStatus').innerText = 'Need login';
                isRunning = false;
                break;
            case 8:
                console.log('Pixel protected');
                document.getElementById('pxBotStatus').innerText = 'Pixel protected';
                break;
            case 9:
                console.log('Cooldown');
                document.getElementById('pxBotStatus').innerText = 'Cooldown';
                isRunning = false;

            setTimeout(() => {
                isRunning = true;
                console.log('Ready');
                document.getElementById('pxBotStatus').innerText = 'Ready';
                drawNextChunk();
            }, 20000);
            break;
            case 10:
                console.log('Captcha detected');
                document.getElementById('pxBotStatus').innerText = 'Captcha detected';
                isRunning = false;
                break;
            case 11:
                console.log('Proxy detected');
                document.getElementById('pxBotStatus').innerText = 'Proxy detected';
                break;
            case 13:
                console.log('Parallel place err');
                document.getElementById('pxBotStatus').innerText = 'Parallel place err';
                break;
            case 18:
                console.log('You banned');
                document.getElementById('pxBotStatus').innerText = 'You banned';
                isRunning = false;
                break;
            default:
                console.log('Unknown error:', retCode);
                document.getElementById('pxBotStatus').innerText = 'Unknown error:', retCode;
        }
    }
};

        ws.onclose = () => {
            setTimeout(connectWebSocket, 200);
        };
    }

    function sendPlacePacket(x, y) {
        const packet = buildPlacePacket(x, y);
        ws.send(packet.buffer);
    }

    function handleFile(file) {
        const reader = new FileReader();
        reader.onload = ev => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);
                imageData = ctx.getImageData(0, 0, img.width, img.height);
                prepareChunks();
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    }

    // 3x3 place
    function prepareChunks() {
        chunkQueue = [];
        const w = imageData.width;
        const h = imageData.height;
        for (let y = 0; y < h; y += CHUNK_SIZE) {
            for (let x = 0; x < w; x += CHUNK_SIZE) {
                chunkQueue.push({x, y});
            }
        }
    }

function drawNextChunk() {
    if (!isRunning || chunkQueue.length === 0) return;
    const {x, y} = chunkQueue.shift();
    const w = Math.min(CHUNK_SIZE, imageData.width - x);
    const h = Math.min(CHUNK_SIZE, imageData.height - y);

    let localQueue = [];
    for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
            const idx = ((y+j) * imageData.width + (x+i)) * 4;
            const r = imageData.data[idx];
            const g = imageData.data[idx+1];
            const b = imageData.data[idx+2];
            const a = imageData.data[idx+3];
            if (a > 128) {
                const colorId = nearestColorId(r,g,b);
                localQueue.push({x: currentX + x + i, y: currentY + y + j, c: colorId});
            }
        }
    }

    function placeLocal() {
        if (!isRunning || localQueue.length === 0) {
            if (chunkQueue.length > 0) {
                setTimeout(drawNextChunk, 500);
            }
            return;
        }
        const p = localQueue.shift();
        color_id = p.c;
        sendPlacePacket(p.x, p.y);
        setTimeout(placeLocal, 1000 + Math.floor(Math.random() * 301));
    }
    placeLocal();
}
})();