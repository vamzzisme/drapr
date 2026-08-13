const fs = require('fs');
const path = require('path');

const serverFile = path.join(__dirname, 'server.js');
const appJsFile = path.join(__dirname, 'public', 'app.js');
const indexHtmlFile = path.join(__dirname, 'public', 'index.html');
const styleCssFile = path.join(__dirname, 'public', 'style.css');

const outMain = path.join(__dirname, 'mac-system-doctor', 'main.js');
const outPreload = path.join(__dirname, 'mac-system-doctor', 'preload.js');
const outAppJs = path.join(__dirname, 'mac-system-doctor', 'renderer', 'app.js');
const outIndexHtml = path.join(__dirname, 'mac-system-doctor', 'renderer', 'index.html');
const outStyleCss = path.join(__dirname, 'mac-system-doctor', 'renderer', 'style.css');

// --- 1. REFACTOR app.js ---
let appJs = fs.readFileSync(appJsFile, 'utf8');

const injection = `
// --- ELECTRON IPC PROXY ---
window.originalFetch = window.fetch;
window.fetch = async function(url, options) {
    if (url.startsWith('/api/')) {
        const body = options && options.body ? options.body : undefined;
        const method = options && options.method ? options.method : 'GET';
        
        let queryPath = null;
        let cleanUrl = url;
        if (url.includes('?path=')) {
            const parts = url.split('?path=');
            cleanUrl = parts[0];
            queryPath = decodeURIComponent(parts[1]);
        }

        const res = await window.electronAPI.invoke(cleanUrl, { method, body, path: queryPath });
        
        return {
            ok: true,
            json: async () => {
                try {
                    return typeof res === 'string' ? JSON.parse(res) : res;
                } catch(e) { return res; }
            }
        };
    }
    return window.originalFetch(url, options);
};

class EventSourceMock {
    constructor(url) {
        if (url === '/api/scan-progress') {
            window.electronAPI.onProgress((data) => {
                if (this.onmessage) {
                    this.onmessage({ data: JSON.stringify(data) });
                }
            });
        }
    }
    close() {}
}
window.EventSource = EventSourceMock;
// --- END PROXY ---

`;

fs.writeFileSync(outAppJs, injection + appJs);

// --- 2. REFACTOR index.html ---
let indexHtml = fs.readFileSync(indexHtmlFile, 'utf8');
indexHtml = indexHtml.replace('<body>', '<body>\n    <div class="titlebar"></div>');
fs.writeFileSync(outIndexHtml, indexHtml);

// --- 3. REFACTOR style.css ---
let styleCss = fs.readFileSync(styleCssFile, 'utf8');
const extraCss = `
.titlebar {
    height: 28px;
    -webkit-app-region: drag;
    background: transparent;
    width: 100%;
    position: fixed;
    top: 0;
    z-index: 9999;
}
body { background-color: transparent !important; }
`;
fs.writeFileSync(outStyleCss, styleCss + extraCss);

// --- 4. REFACTOR preload.js ---
const preloadCode = `
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    invoke: (url, options) => ipcRenderer.invoke('api-call', { url, ...options }),
    onProgress: (callback) => ipcRenderer.on('scan-progress', (_event, value) => callback(value))
});
`;
fs.writeFileSync(outPreload, preloadCode);

// --- 5. REFACTOR main.js ---
const mainCode = `
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

// We will mock http.createServer to steal the request handler from server.js
const http = require('http');
let requestHandler;
const originalCreateServer = http.createServer;
http.createServer = function(handler) {
    requestHandler = handler;
    return { listen: () => { console.log('Mock server listening bypassed.'); } };
};

// Require server.js to load all its functions and set the requestHandler
require(path.join(__dirname, '..', 'server.js'));

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        frame: false,
        vibrancy: 'under-window',
        visualEffectState: 'active',
        titleBarStyle: 'hiddenInset',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    mainWindow.loadFile('renderer/index.html');
}

app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// IPC handler that bridges to server.js's router
ipcMain.handle('api-call', async (event, { url, method, body, path: queryPath }) => {
    return new Promise((resolve) => {
        
        let fullUrl = url;
        if (queryPath) {
            fullUrl = \`\${url}?path=\${encodeURIComponent(queryPath)}\`;
        }

        const req = {
            url: fullUrl,
            method: method || 'GET',
            on: (event, cb) => {
                if (event === 'data' && body) cb(Buffer.from(body));
                if (event === 'end') cb();
            }
        };

        const res = {
            writeHead: () => {},
            write: (data) => {
                if (url === '/api/scan-progress' || typeof data === 'string' && data.startsWith('data: ')) {
                    const str = data.toString();
                    if (str.startsWith('data: ')) {
                        try {
                            const json = JSON.parse(str.replace('data: ', '').trim());
                            if (mainWindow) mainWindow.webContents.send('scan-progress', json);
                        } catch (e) {}
                    }
                }
            },
            end: (data) => {
                if (data) {
                    try {
                        resolve(JSON.parse(data.toString()));
                    } catch(e) {
                        resolve(data.toString());
                    }
                } else {
                    resolve();
                }
            }
        };

        requestHandler(req, res);
    });
});
`;
fs.writeFileSync(outMain, mainCode);

console.log("Refactoring complete.");
