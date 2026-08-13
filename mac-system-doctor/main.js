
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

// We will mock http.createServer to steal the request handler from server.js
const http = require('http');
let requestHandler;
const originalCreateServer = http.createServer;
http.createServer = function (handler) {
    requestHandler = handler;
    return { listen: () => { console.log('Mock server listening bypassed.'); } };
};

// Require server.js to load all its functions and set the requestHandler
try {
    // Production (packaged in app.asar)
    require(path.join(__dirname, 'server.js'));
} catch (e) {
    // Development (running from mac-system-doctor)
    require(path.join(__dirname, '..', 'server.js'));
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 16, y: 14 },
        vibrancy: 'under-window',
        visualEffectState: 'active',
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

// IPC handler: Move file to Trash
ipcMain.handle('trash-item', async (event, filePath) => {
    try {
        await shell.trashItem(filePath);
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

// IPC handler that bridges to server.js's router
ipcMain.handle('get-version', () => app.getVersion());
ipcMain.handle('api-call', async (event, { url, method, body, path: queryPath }) => {
    return new Promise((resolve) => {

        let fullUrl = url;
        if (queryPath) {
            fullUrl = `${url}?path=${encodeURIComponent(queryPath)}`;
        }

        const req = {
            url: fullUrl,
            method: method || 'GET',
            headers: { host: 'localhost' },
            on: (event, cb) => {
                if (event === 'data' && body) cb(Buffer.from(body));
                if (event === 'end') cb();
            }
        };

        const res = {
            setHeader: () => { },
            writeHead: () => { },
            write: (data) => {
                if (url === '/api/scan-progress' || typeof data === 'string' && data.startsWith('data: ')) {
                    const str = data.toString();
                    if (str.startsWith('data: ')) {
                        try {
                            const json = JSON.parse(str.replace('data: ', '').trim());
                            if (mainWindow) mainWindow.webContents.send('scan-progress', json);
                        } catch (e) { }
                    }
                }
            },
            end: (data) => {
                if (data) {
                    try {
                        resolve(JSON.parse(data.toString()));
                    } catch (e) {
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
