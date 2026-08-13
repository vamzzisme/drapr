const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec, execSync } = require('child_process');
const os = require('os');
const crypto = require('crypto');

const PORT = 3000;
const HOME_DIR = os.homedir();

// Global terminal logs to stream to the GUI
let terminalLogs = [];
function addLog(type, text) {
    terminalLogs.push({
        time: new Date().toLocaleTimeString(),
        type, // 'input', 'stdout', 'stderr', 'info'
        text: text.trim()
    });
    // Keep last 1000 lines
    if (terminalLogs.length > 1000) terminalLogs.shift();
}

// Helper to execute commands and log outputs
function runCommand(cmd) {
    return new Promise((resolve) => {
        addLog('input', `$ ${cmd}`);
        exec(cmd, (error, stdout, stderr) => {
            if (stdout) addLog('stdout', stdout);
            if (stderr) addLog('stderr', stderr);
            if (error) {
                resolve({ error, stdout, stderr });
            } else {
                resolve({ stdout, stderr });
            }
        });
    });
}

// SSE Clients for real-time progress updates
let sseClients = [];
function sendProgress(status, message, percentage = null) {
    const data = JSON.stringify({ status, message, percentage });
    sseClients.forEach(res => {
        res.write(`data: ${data}\n\n`);
    });
}

// Safety check for deletions
function isPathSafeToDelete(targetPath) {
    const resolvedPath = path.resolve(targetPath);
    
    // 1. Block root-level system folders
    const systemBlacklist = [
        '/',
        '/System',
        '/Library',
        '/usr',
        '/usr/bin',
        '/usr/sbin',
        '/bin',
        '/sbin',
        '/var',
        '/etc',
        '/dev',
        '/private'
    ];

    if (systemBlacklist.some(b => resolvedPath === path.resolve(b) || resolvedPath.startsWith(path.resolve(b) + '/'))) {
        return false;
    }

    // 2. Block Home directory itself
    if (resolvedPath === HOME_DIR) {
        return false;
    }

    // 3. Block critical standard folders in Home directory
    const userBlacklist = [
        path.join(HOME_DIR, 'Desktop'),
        path.join(HOME_DIR, 'Documents'),
        path.join(HOME_DIR, 'Downloads')
    ];

    if (userBlacklist.some(b => resolvedPath === b || resolvedPath.startsWith(b + '/'))) {
        return false;
    }

    // 4. Block Library folder inside Home, except Caches
    const libraryPath = path.join(HOME_DIR, 'Library');
    const cachesPath = path.join(HOME_DIR, 'Library/Caches');
    const npmCachePath = path.join(HOME_DIR, '.npm');
    
    if (resolvedPath === libraryPath || resolvedPath.startsWith(libraryPath + '/')) {
        if (resolvedPath === cachesPath || resolvedPath.startsWith(cachesPath + '/')) {
            return true;
        }
        return false;
    }
    
    if (resolvedPath === npmCachePath || resolvedPath.startsWith(npmCachePath + '/')) {
        return true;
    }

    // Anything else is safe
    return true;
}

// Helper to safely empty directory contents without deleting the directory itself
function emptyDirectoryContents(dirPath) {
    try {
        if (fs.existsSync(dirPath)) {
            const files = fs.readdirSync(dirPath);
            for (const file of files) {
                const filePath = path.join(dirPath, file);
                try {
                    fs.rmSync(filePath, { recursive: true, force: true });
                } catch (err) {
                    addLog('stderr', `Failed to delete cache item ${file}: ${err.message}`);
                }
            }
        }
    } catch (e) {
        addLog('stderr', `Error reading/emptying directory ${dirPath}: ${e.message}`);
    }
}

// Helper to compute directory size using du (fast on macOS)
function getDirectorySize(dirPath) {
    return new Promise((resolve) => {
        // Escaping spaces in path
        exec(`du -sk "${dirPath.replace(/"/g, '\\"')}"`, (error, stdout, stderr) => {
            if (!stdout || stdout.trim() === '') {
                resolve(0);
            } else {
                const parts = stdout.trim().split(/\s+/);
                const kb = parseInt(parts[0], 10);
                resolve(isNaN(kb) ? 0 : kb * 1024); // Bytes
            }
        });
    });
}

// Recursive helper for scanning directory sizes in Node.js
function getFolderSizeSync(dirPath) {
    let size = 0;
    try {
        const stats = fs.lstatSync(dirPath);
        if (stats.isDirectory()) {
            const files = fs.readdirSync(dirPath);
            for (const file of files) {
                size += getFolderSizeSync(path.join(dirPath, file));
            }
        } else {
            size += stats.size;
        }
    } catch (e) {
        // ignore errors for missing permissions
    }
    return size;
}

// Global Junk Targets Configuration
const junkTargets = [
    { id: 'app-caches', name: 'Application Caches', paths: [path.join(HOME_DIR, 'Library/Caches')], uiPath: path.join(HOME_DIR, 'Library/Caches'), desc: 'Temporary cache files generated by installed applications.' },
    { id: 'app-logs', name: 'Application Logs', paths: [path.join(HOME_DIR, 'Library/Logs')], uiPath: path.join(HOME_DIR, 'Library/Logs'), desc: 'Diagnostic and debug log files accumulated over time.' },
    { id: 'xcode-derived', name: 'Xcode Derived Data', paths: [path.join(HOME_DIR, 'Library/Developer/Xcode/DerivedData')], uiPath: path.join(HOME_DIR, 'Library/Developer/Xcode/DerivedData'), desc: 'Build outputs, indexes, and intermediate files created by Xcode.' },
    { id: 'brew-cache', name: 'Homebrew Cache', paths: [path.join(HOME_DIR, 'Library/Caches/Homebrew')], uiPath: path.join(HOME_DIR, 'Library/Caches/Homebrew'), desc: 'Cached formula downloads and build records kept by Homebrew.' },
    { id: 'npm-cache', name: 'NPM Global Cache', paths: [path.join(HOME_DIR, '.npm')], uiPath: path.join(HOME_DIR, '.npm'), desc: 'Local cache of downloaded npm packages and dependencies.' },
    { id: 'browser-cache', name: 'Browser Caches', paths: [
        path.join(HOME_DIR, 'Library/Caches/com.apple.Safari'),
        path.join(HOME_DIR, 'Library/Containers/com.apple.Safari/Data/Library/Caches'),
        path.join(HOME_DIR, 'Library/Caches/Google/Chrome'),
        path.join(HOME_DIR, 'Library/Caches/Firefox'),
        path.join(HOME_DIR, 'Library/Caches/Mozilla/Firefox/Profiles')
    ], uiPath: 'Multiple browser cache directories', desc: 'Cache files from Safari, Chrome, and Firefox.' }
];

// Start HTTP server
const server = http.createServer((req, res) => {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
    const pathname = parsedUrl.pathname;

    // Server-Sent Events Endpoint
    if (pathname === '/api/scan-progress') {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive'
        });
        res.write('data: {"status": "connected", "message": "Scanner connection established"}\n\n');
        sseClients.push(res);
        req.on('close', () => {
            sseClients = sseClients.filter(c => c !== res);
        });
        return;
    }

    // Disk Space API
    if (pathname === '/api/disk') {
        exec('df -g ~', (err, stdout) => {
            if (err || !stdout) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Failed to read disk space' }));
                return;
            }
            // Parse df -g output
            const lines = stdout.trim().split('\n');
            if (lines.length > 1) {
                const parts = lines[1].split(/\s+/);
                // On macOS: Filesystem, 1024-blocks (or 1G-blocks for df -g), Used, Available, Capacity, iused, ifree, %iused, Mounted on
                const sizeGB = parseInt(parts[1], 10);
                const usedGB = parseInt(parts[2], 10);
                const availGB = parseInt(parts[3], 10);
                const capacity = parts[4];
                
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ 
                    sizeGB, 
                    usedGB, 
                    availGB, 
                    capacity,
                    homeDir: HOME_DIR,
                    username: os.userInfo().username
                }));
            } else {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Failed to parse disk space' }));
            }
        });
        return;
    }

    // Applications Scan API
    if (pathname === '/api/scan-apps') {
        sendProgress('apps', 'Scanning /Applications folder...', 10);
        const appPaths = ['/Applications', path.join(HOME_DIR, 'Applications')];
        const apps = [];

        let scannedCount = 0;
        let appsToScan = [];

        appPaths.forEach(dir => {
            try {
                if (fs.existsSync(dir)) {
                    const files = fs.readdirSync(dir);
                    files.forEach(file => {
                        if (file.endsWith('.app')) {
                            appsToScan.push(path.join(dir, file));
                        }
                    });
                }
            } catch (e) {
                addLog('stderr', `Error reading apps directory: ${e.message}`);
            }
        });

        if (appsToScan.length === 0) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify([]));
            return;
        }

        const scanNextApp = () => {
            if (scannedCount >= appsToScan.length) {
                sendProgress('apps', 'App scan completed!', 100);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(apps));
                return;
            }

            const appPath = appsToScan[scannedCount];
            const appName = path.basename(appPath, '.app');
            const percent = Math.round((scannedCount / appsToScan.length) * 90) + 10;
            sendProgress('apps', `Analyzing size and usage for ${appName}...`, percent);

            // Determine if App Store or Web (App Store apps contain Contents/_MASReceipt)
            const isAppStore = fs.existsSync(path.join(appPath, 'Contents/_MASReceipt'));

            // Check size (fast check using du)
            exec(`du -sk "${appPath}"`, (duErr, duStdout) => {
                let sizeMB = 0;
                if (!duErr && duStdout) {
                    const kb = parseInt(duStdout.trim().split(/\s+/)[0], 10);
                    sizeMB = Math.round((kb / 1024) * 100) / 100;
                }

                // Query Last Opened date using mdls
                exec(`mdls -name kMDItemLastUsedDate "${appPath}"`, (mdlsErr, mdlsStdout) => {
                    let lastUsed = 'Unknown';
                    if (!mdlsErr && mdlsStdout && mdlsStdout.includes('=')) {
                        const dateStr = mdlsStdout.split('=')[1].trim();
                        if (dateStr !== '(null)') {
                            lastUsed = dateStr.replace(/"/g, '');
                        }
                    }

                    apps.push({
                        name: appName,
                        path: appPath,
                        sizeMB,
                        isAppStore,
                        lastUsed
                    });

                    scannedCount++;
                    scanNextApp();
                });
            });
        };

        scanNextApp();
        return;
    }

    // Homebrew packages scan
    if (pathname === '/api/scan-brew') {
        sendProgress('brew', 'Querying Homebrew packages...', 20);
        
        exec('which brew', (brewErr, brewPathStdout) => {
            if (brewErr || !brewPathStdout) {
                sendProgress('brew', 'Homebrew not found', 100);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ installed: false, packages: [], outdated: [] }));
                return;
            }

            const brewBin = brewPathStdout.trim();
            sendProgress('brew', 'Scanning Homebrew versions...', 40);

            exec(`${brewBin} list --versions`, (listErr, listStdout) => {
                if (listErr) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: 'Failed to run brew list' }));
                    return;
                }

                const packages = [];
                const lines = listStdout.trim().split('\n').filter(Boolean);
                
                // Determine Cellar prefix
                const isAppleSilicon = os.arch() === 'arm64';
                const cellarPrefix = isAppleSilicon ? '/opt/homebrew/Cellar' : '/usr/local/Cellar';

                sendProgress('brew', 'Fetching package sizes...', 60);

                const scanPackageSizes = async () => {
                    for (let i = 0; i < lines.length; i++) {
                        const line = lines[i];
                        const parts = line.split(/\s+/);
                        const name = parts[0];
                        const version = parts[1];
                        
                        const packagePath = path.join(cellarPrefix, name, version);
                        let sizeBytes = 0;
                        if (fs.existsSync(packagePath)) {
                            sizeBytes = await getDirectorySize(packagePath);
                        }

                        packages.push({
                            name,
                            version,
                            sizeMB: Math.round((sizeBytes / (1024 * 1024)) * 100) / 100
                        });
                        
                        const percent = Math.round((i / lines.length) * 20) + 60;
                        sendProgress('brew', `Scanning sizes: ${name}...`, percent);
                    }

                    // Query outdated packages
                    sendProgress('brew', 'Checking for outdated Homebrew packages...', 85);
                    exec(`${brewBin} outdated --json`, (outdatedErr, outdatedStdout) => {
                        let outdated = [];
                        try {
                            if (outdatedStdout) {
                                const parsed = JSON.parse(outdatedStdout);
                                // Depending on brew output schema, it might be an array of objects or an object of formulaes
                                if (Array.isArray(parsed)) {
                                    outdated = parsed.map(p => p.name || p);
                                } else if (parsed.formulae) {
                                    outdated = parsed.formulae.map(p => p.name);
                                }
                            }
                        } catch (e) {
                            // Outdated check might fail or return different formats
                            addLog('stderr', `Brew outdated parse failure: ${e.message}`);
                        }

                        sendProgress('brew', 'Homebrew scan completed!', 100);
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({
                            installed: true,
                            packages,
                            outdated
                        }));
                    });
                };

                scanPackageSizes();
            });
        });
        return;
    }

    // Environments Scan API (Python, Java, etc.)
    if (pathname === '/api/scan-envs') {
        sendProgress('envs', 'Searching for environments...', 10);
        const runtimes = [];

        // 1. JAVA SCAN
        sendProgress('envs', 'Scanning Java installations...', 30);
        exec('/usr/libexec/java_home -V 2>&1', (javaErr, javaStdout) => {
            if (!javaErr && javaStdout) {
                const lines = javaStdout.split('\n');
                lines.forEach(line => {
                    // Match paths containing JavaVirtualMachines or similar
                    if (line.includes('/') && (line.includes('Java') || line.includes('JDK'))) {
                        const parts = line.trim().split(/\s+/);
                        // Typically: "17.0.1, x86_64: "Java SE 17.0.1" /Library/Java/JavaVirtualMachines/jdk-17.0.1.jdk/Contents/Home"
                        const version = parts[0];
                        const idx = line.indexOf('/');
                        if (idx !== -1) {
                            const javaPath = line.substring(idx).trim();
                            runtimes.push({
                                type: 'Java',
                                name: `JDK ${version}`,
                                version,
                                path: javaPath
                            });
                        }
                    }
                });
            }

            // 2. PYTHON SCAN
            sendProgress('envs', 'Scanning Python runtimes...', 50);
            
            // Common Python binary names to check
            const pythonExecs = [
                '/usr/bin/python3',
                '/opt/homebrew/bin/python3',
                '/usr/local/bin/python3'
            ];

            const scanPythons = async () => {
                for (const pyPath of pythonExecs) {
                    if (fs.existsSync(pyPath)) {
                        try {
                            const version = execSync(`"${pyPath}" --version`).toString().trim().replace('Python ', '');
                            runtimes.push({
                                type: 'Python',
                                name: `System/Brew Python`,
                                version,
                                path: pyPath
                            });
                        } catch (e) {
                            // binary error
                        }
                    }
                }

                // Check pyenv
                const pyenvPath = path.join(HOME_DIR, '.pyenv/versions');
                if (fs.existsSync(pyenvPath)) {
                    sendProgress('envs', 'Scanning Pyenv environments...', 70);
                    try {
                        const dirs = fs.readdirSync(pyenvPath);
                        dirs.forEach(version => {
                            runtimes.push({
                                type: 'Python',
                                name: `Pyenv Python`,
                                version,
                                path: path.join(pyenvPath, version)
                            });
                        });
                    } catch (e) {
                        addLog('stderr', `Pyenv scan error: ${e.message}`);
                    }
                }

                // Check Conda
                const condaPaths = [
                    path.join(HOME_DIR, '.conda/envs'),
                    path.join(HOME_DIR, 'miniconda3/envs'),
                    path.join(HOME_DIR, 'anaconda3/envs')
                ];
                
                condaPaths.forEach(cPath => {
                    if (fs.existsSync(cPath)) {
                        sendProgress('envs', 'Scanning Conda environments...', 85);
                        try {
                            const dirs = fs.readdirSync(cPath);
                            dirs.forEach(env => {
                                runtimes.push({
                                    type: 'Python (Conda)',
                                    name: `Conda: ${env}`,
                                    version: 'Conda Env',
                                    path: path.join(cPath, env)
                                });
                            });
                        } catch (e) {
                            // ignore
                        }
                    }
                });

                sendProgress('envs', 'Environment scan completed!', 100);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(runtimes));
            };

            scanPythons();
        });
        return;
    }

    // Local Binary Binaries API
    if (pathname === '/api/scan-bin') {
        sendProgress('bin', 'Scanning local binary directories...', 20);
        const binDirs = ['/usr/local/bin', '/opt/homebrew/bin', path.join(HOME_DIR, 'local/bin'), path.join(HOME_DIR, '.local/bin')];
        const binaries = [];

        binDirs.forEach(dir => {
            if (fs.existsSync(dir)) {
                try {
                    const files = fs.readdirSync(dir);
                    files.forEach(file => {
                        const filePath = path.join(dir, file);
                        try {
                            const stats = fs.lstatSync(filePath);
                            let sizeBytes = stats.size;
                            let isSymlink = stats.isSymbolicLink();
                            let linkTarget = '';
                            
                            if (isSymlink) {
                                linkTarget = fs.readlinkSync(filePath);
                            }

                            // Only include executable files or symlinks
                            const isExecutable = !isSymlink && (stats.mode & 0o111); // executable by anyone
                            if (isExecutable || isSymlink) {
                                binaries.push({
                                    name: file,
                                    path: filePath,
                                    sizeKB: Math.round((sizeBytes / 1024) * 100) / 100,
                                    isSymlink,
                                    linkTarget
                                });
                            }
                        } catch (statErr) {
                            // permission errors
                        }
                    });
                } catch (readErr) {
                    addLog('stderr', `Error reading binary directory: ${readErr.message}`);
                }
            }
        });

        sendProgress('bin', 'Binary scan completed!', 100);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(binaries));
        return;
    }

    // Node Modules Scan API
    if (pathname === '/api/scan-node-modules') {
        const rootScanPath = parsedUrl.searchParams.get('path') || HOME_DIR;
        sendProgress('nodemodules', `Searching for node_modules in ${rootScanPath}...`, 5);
        
        const results = [];
        let foldersScanned = 0;

        const findNodeModules = async (currentDir, depth = 0) => {
            if (depth > 6) return; // Cap search depth for speed
            
            try {
                const files = fs.readdirSync(currentDir);
                foldersScanned++;
                if (foldersScanned % 100 === 0) {
                    sendProgress('nodemodules', `Traversed ${foldersScanned} directories...`, Math.min(95, Math.round(5 + foldersScanned/50)));
                }

                // If node_modules folder is found here, add it and do not go deeper
                if (files.includes('node_modules')) {
                    const nmPath = path.join(currentDir, 'node_modules');
                    sendProgress('nodemodules', `Calculating size of ${nmPath}...`);
                    const sizeBytes = await getDirectorySize(nmPath);
                    results.push({
                        path: nmPath,
                        sizeMB: Math.round((sizeBytes / (1024 * 1024)) * 100) / 100,
                        lastModified: fs.statSync(nmPath).mtime
                    });
                    return;
                }

                // Otherwise recurse into subdirectories
                for (const file of files) {
                    // Ignore hidden files, system, caches, node_modules, and git directories
                    if (file.startsWith('.') || 
                        file === 'node_modules' || 
                        file === 'Library' || 
                        file === 'Caches' || 
                        file === 'System' ||
                        file === 'Applications' ||
                        file === 'Pictures' ||
                        file === 'Music' ||
                        file === 'Movies' ||
                        file === 'Desktop' ||
                        file === 'Downloads' ||
                        file === '.git') {
                        continue;
                    }

                    const fullPath = path.join(currentDir, file);
                    try {
                        const stats = fs.statSync(fullPath);
                        if (stats.isDirectory()) {
                            await findNodeModules(fullPath, depth + 1);
                        }
                    } catch (e) {
                        // ignore permission errors
                    }
                }
            } catch (e) {
                // ignore permission errors
            }
        };

        const scan = async () => {
            await findNodeModules(rootScanPath);
            sendProgress('nodemodules', 'node_modules scan completed!', 100);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(results.sort((a, b) => b.sizeMB - a.sizeMB)));
        };

        scan();
        return;
    }

    // Duplicate Files Finder API
    if (pathname === '/api/scan-duplicates') {
        const rootScanPath = parsedUrl.searchParams.get('path') || HOME_DIR;
        sendProgress('duplicates', `Scanning for duplicates in ${rootScanPath}...`, 10);
        
        const filesBySize = {};
        let foldersScanned = 0;

        const scanDir = (currentDir, depth = 0) => {
            if (depth > 5) return; // Cap depth for safety
            
            try {
                const files = fs.readdirSync(currentDir);
                foldersScanned++;
                if (foldersScanned % 100 === 0) {
                    sendProgress('duplicates', `Traversed ${foldersScanned} folders...`, Math.min(60, 10 + Math.round(foldersScanned/50)));
                }

                files.forEach(file => {
                    // Skip typical system and large packages
                    if (file.startsWith('.') || 
                        file === 'node_modules' || 
                        file === 'Library' || 
                        file === 'Caches' || 
                        file === '.git') {
                        return;
                    }

                    const filePath = path.join(currentDir, file);
                    try {
                        const stats = fs.statSync(filePath);
                        if (stats.isDirectory()) {
                            scanDir(filePath, depth + 1);
                        } else if (stats.isFile() && stats.size > 1024 * 1024) { // Only check files larger than 1MB
                            const size = stats.size;
                            if (!filesBySize[size]) {
                                filesBySize[size] = [];
                            }
                            filesBySize[size].push(filePath);
                        }
                    } catch (e) {
                        // permission
                    }
                });
            } catch (e) {
                // permission
            }
        };

        const findDuplicates = async () => {
            scanDir(rootScanPath);
            
            // Filter out unique file sizes
            const sizeGroups = Object.keys(filesBySize).filter(size => filesBySize[size].length > 1);
            
            sendProgress('duplicates', `Hashing candidate files...`, 60);
            
            const duplicates = {};
            let hashedCount = 0;
            const totalCandidates = sizeGroups.reduce((acc, size) => acc + filesBySize[size].length, 0);

            const getFileHash = (filePath) => {
                return new Promise((resolve) => {
                    const hash = crypto.createHash('md5');
                    const stream = fs.createReadStream(filePath, { start: 0, end: 512 * 1024 }); // Hash first 512KB for speed
                    stream.on('data', data => hash.update(data));
                    stream.on('end', () => resolve(hash.digest('hex')));
                    stream.on('error', () => resolve(null));
                });
            };

            for (let i = 0; i < sizeGroups.length; i++) {
                const size = sizeGroups[i];
                const filePaths = filesBySize[size];
                const hashes = {};

                for (const filePath of filePaths) {
                    hashedCount++;
                    const percent = Math.round((hashedCount / totalCandidates) * 35) + 60;
                    sendProgress('duplicates', `Hashing file ${hashedCount}/${totalCandidates}...`, percent);
                    
                    const hash = await getFileHash(filePath);
                    if (hash) {
                        if (!hashes[hash]) {
                            hashes[hash] = [];
                        }
                        hashes[hash].push(filePath);
                    }
                }

                // Any hash with > 1 file is a true duplicate
                Object.keys(hashes).forEach(hash => {
                    if (hashes[hash].length > 1) {
                        duplicates[hash] = {
                            sizeBytes: parseInt(size, 10),
                            files: hashes[hash]
                        };
                    }
                });
            }

            sendProgress('duplicates', 'Duplicates scan completed!', 100);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(duplicates));
        };

        findDuplicates();
        return;
    }

    // Cleaning API (safely deletes files/directories or runs clean commands)
    if (pathname === '/api/clean') {
        if (req.method !== 'POST') {
            res.writeHead(405, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
        }

        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', async () => {
            try {
                const data = JSON.parse(body);
                const { type, targets } = data; // type: 'files', 'brew', 'npm-cache', 'brew-cleanup'

                if (type === 'files') {
                    const deleted = [];
                    const failed = [];

                    for (const target of targets) {
                        if (!isPathSafeToDelete(target)) {
                            addLog('stderr', `Blocked unsafe deletion attempt: ${target}`);
                            failed.push({ path: target, error: 'Path is blacklisted or system-critical' });
                            continue;
                        }

                        try {
                            if (fs.existsSync(target)) {
                                addLog('info', `Moving to Trash: ${target}`);
                                // Move to macOS Trash via osascript
                                const escapedPath = target.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
                                const result = await runCommand(`osascript -e 'tell application "Finder" to delete POSIX file "${escapedPath}"'`);
                                if (result.error) {
                                    // Fallback to direct delete if osascript fails
                                    addLog('info', `Trash failed, falling back to direct delete: ${target}`);
                                    fs.rmSync(target, { recursive: true, force: true });
                                }
                                deleted.push(target);
                            } else {
                                failed.push({ path: target, error: 'Path does not exist' });
                            }
                        } catch (err) {
                            addLog('stderr', `Deletion failed for ${target}: ${err.message}`);
                            failed.push({ path: target, error: err.message });
                        }
                    }

                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, deleted, failed }));
                } 
                else if (type === 'brew') {
                    // Uninstall Homebrew package
                    const pkgName = targets[0];
                    addLog('info', `Running brew uninstall for: ${pkgName}`);
                    const result = await runCommand(`brew uninstall "${pkgName}"`);
                    if (result.error) {
                        res.writeHead(500, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ error: `Failed to uninstall ${pkgName}`, details: result.stderr }));
                    } else {
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ success: true, output: result.stdout }));
                    }
                }
                else if (type === 'brew-cleanup') {
                    addLog('info', `Running Homebrew cleanup...`);
                    const result = await runCommand('brew cleanup');
                    if (result.error) {
                        res.writeHead(500, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ error: 'Failed to run brew cleanup', details: result.stderr }));
                    } else {
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ success: true, output: result.stdout }));
                    }
                }
                else if (type === 'npm-cache') {
                    addLog('info', `Running npm cache clean...`);
                    const result = await runCommand('npm cache clean --force');
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, output: result.stdout || 'NPM Cache Cleaned!' }));
                }
                else if (type === 'junk') {
                    const cleaned = [];
                    const failed = [];
                    
                    for (const targetId of targets) {
                        try {
                            if (targetId === 'app-caches') {
                                const cacheDir = path.join(HOME_DIR, 'Library/Caches');
                                addLog('info', `Emptying Application Caches: ${cacheDir}`);
                                emptyDirectoryContents(cacheDir);
                                cleaned.push(targetId);
                            }
                            else if (targetId === 'app-logs') {
                                const logsDir = path.join(HOME_DIR, 'Library/Logs');
                                addLog('info', `Emptying Application Logs: ${logsDir}`);
                                emptyDirectoryContents(logsDir);
                                cleaned.push(targetId);
                            }
                            else if (targetId === 'xcode-derived') {
                                const derivedDir = path.join(HOME_DIR, 'Library/Developer/Xcode/DerivedData');
                                addLog('info', `Deleting Xcode Derived Data: ${derivedDir}`);
                                if (fs.existsSync(derivedDir)) {
                                    fs.rmSync(derivedDir, { recursive: true, force: true });
                                }
                                cleaned.push(targetId);
                            }
                            else if (targetId === 'brew-cache') {
                                const brewCacheDir = path.join(HOME_DIR, 'Library/Caches/Homebrew');
                                addLog('info', `Emptying Homebrew Cache: ${brewCacheDir}`);
                                emptyDirectoryContents(brewCacheDir);
                                await runCommand('brew cleanup -s');
                                cleaned.push(targetId);
                            }
                            else if (targetId === 'npm-cache') {
                                const npmCacheDir = path.join(HOME_DIR, '.npm');
                                addLog('info', `Emptying NPM Cache: ${npmCacheDir}`);
                                emptyDirectoryContents(npmCacheDir);
                                await runCommand('npm cache clean --force');
                                cleaned.push(targetId);
                            }
                            else if (targetId === 'browser-cache') {
                                const targetDef = junkTargets.find(t => t.id === targetId);
                                if (targetDef) {
                                    for (const p of targetDef.paths) {
                                        addLog('info', `Emptying Browser Cache: ${p}`);
                                        emptyDirectoryContents(p);
                                    }
                                    cleaned.push(targetId);
                                }
                            }
                            else {
                                failed.push({ id: targetId, error: 'Unknown junk target' });
                            }
                        } catch (err) {
                            addLog('stderr', `Clean failed for junk ID ${targetId}: ${err.message}`);
                            failed.push({ id: targetId, error: err.message });
                        }
                    }
                    
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, cleaned, failed }));
                }
                else {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: 'Invalid cleaning type' }));
                }
            } catch (e) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Failed to process cleaning request', details: e.message }));
            }
        });
        return;
    }

    // Junk Scan API
    if (pathname === '/api/scan-junk') {
        sendProgress('junk', 'Scanning junk directories...', 10);
        const results = [];
        
        const scanJunk = async () => {
            for (let i = 0; i < junkTargets.length; i++) {
                const target = junkTargets[i];
                const percent = Math.round((i / junkTargets.length) * 80) + 10;
                sendProgress('junk', `Measuring size of ${target.name}...`, percent);
                
                let sizeBytes = 0;
                for (const p of target.paths) {
                    if (fs.existsSync(p)) {
                        sizeBytes += await getDirectorySize(p);
                    }
                }
                
                results.push({
                    id: target.id,
                    name: target.name,
                    path: target.uiPath,
                    desc: target.desc,
                    sizeMB: Math.round((sizeBytes / (1024 * 1024)) * 100) / 100
                });
            }
            
            sendProgress('junk', 'Junk scan completed!', 100);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(results));
        };
        
        scanJunk();
        return;
    }

    // File Finder API (Large Files & Installers)
    if (pathname === '/api/scan-file-finder') {
        sendProgress('filefinder', 'Scanning user directories...', 10);
        
        const scanPaths = [
            path.join(HOME_DIR, 'Desktop'),
            path.join(HOME_DIR, 'Documents'),
            path.join(HOME_DIR, 'Downloads'),
            path.join(HOME_DIR, 'Movies'),
            path.join(HOME_DIR, 'Music'),
            path.join(HOME_DIR, 'Pictures')
        ];
        
        const largeFiles = {
            'over5gb': [],
            '1to5gb': [],
            '500mbto1gb': [],
            '50mbto500mb': []
        };
        const installers = [];
        
        let filesScanned = 0;
        
        const scanDir = (currentDir, depth = 0) => {
            if (depth > 6) return;
            
            try {
                if (!fs.existsSync(currentDir)) return;
                const files = fs.readdirSync(currentDir);
                
                filesScanned++;
                if (filesScanned % 20 === 0) {
                    sendProgress('filefinder', `Scanning... (Checked ${filesScanned} folders)`, Math.min(90, 10 + Math.round(filesScanned/10)));
                }

                files.forEach(file => {
                    // Skip hidden files or specific app internals
                    if (file.startsWith('.') || file.endsWith('.app')) {
                        return;
                    }
                    
                    const filePath = path.join(currentDir, file);
                    try {
                        const stats = fs.statSync(filePath);
                        if (stats.isDirectory()) {
                            scanDir(filePath, depth + 1);
                        } else if (stats.isFile()) {
                            const sizeMB = stats.size / (1024 * 1024);
                            
                            // Check Installers
                            if (file.endsWith('.dmg') || file.endsWith('.pkg')) {
                                installers.push({
                                    name: file,
                                    path: filePath,
                                    sizeMB: Math.round(sizeMB * 100) / 100,
                                    lastModified: stats.mtime
                                });
                            }
                            
                            // Check Large Files
                            if (sizeMB > 5000) {
                                largeFiles['over5gb'].push({ name: file, path: filePath, sizeMB: Math.round(sizeMB * 100) / 100, lastModified: stats.mtime });
                            } else if (sizeMB > 1000) {
                                largeFiles['1to5gb'].push({ name: file, path: filePath, sizeMB: Math.round(sizeMB * 100) / 100, lastModified: stats.mtime });
                            } else if (sizeMB > 500) {
                                largeFiles['500mbto1gb'].push({ name: file, path: filePath, sizeMB: Math.round(sizeMB * 100) / 100, lastModified: stats.mtime });
                            } else if (sizeMB > 50) {
                                largeFiles['50mbto500mb'].push({ name: file, path: filePath, sizeMB: Math.round(sizeMB * 100) / 100, lastModified: stats.mtime });
                            }
                        }
                    } catch (e) {
                        // permission error on stat
                    }
                });
            } catch (e) {
                // permission error on readdir
            }
        };

        const runScan = async () => {
            for (const p of scanPaths) {
                scanDir(p);
            }
            
            // Sort arrays by size descending
            const sortDesc = (a, b) => b.sizeMB - a.sizeMB;
            largeFiles['over5gb'].sort(sortDesc);
            largeFiles['1to5gb'].sort(sortDesc);
            largeFiles['500mbto1gb'].sort(sortDesc);
            largeFiles['50mbto500mb'].sort(sortDesc);
            installers.sort(sortDesc);
            
            sendProgress('filefinder', 'File scan completed!', 100);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ largeFiles, installers }));
        };
        
        runScan();
        return;
    }

    // Terminal Logs API
    if (pathname === '/api/logs') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(terminalLogs));
        return;
    }

    // Static files hosting
    let filePath = path.join(__dirname, 'public', pathname === '/' ? 'index.html' : pathname);
    
    // Safety check to ensure paths stay inside public folder
    const relative = path.relative(path.join(__dirname, 'public'), filePath);
    const isSafe = relative && !relative.startsWith('..') && !path.isAbsolute(relative);
    
    if (!isSafe && pathname !== '/') {
        res.writeHead(403);
        res.end('Access Denied');
        return;
    }

    fs.exists(filePath, exists => {
        if (exists) {
            const extname = path.extname(filePath);
            let contentType = 'text/html';
            switch (extname) {
                case '.js': contentType = 'text/javascript'; break;
                case '.css': contentType = 'text/css'; break;
                case '.json': contentType = 'application/json'; break;
                case '.png': contentType = 'image/png'; break;
                case '.jpg': contentType = 'image/jpg'; break;
                case '.svg': contentType = 'image/svg+xml'; break;
            }
            res.writeHead(200, { 'Content-Type': contentType });
            fs.createReadStream(filePath).pipe(res);
        } else {
            res.writeHead(404);
            res.end('Not Found');
        }
    });
});

// Start listening and launch browser
server.listen(PORT, () => {
    addLog('info', `Server running on http://localhost:${PORT}`);
    console.log(`Server running on http://localhost:${PORT}`);
    
    // Automatically open browser on launch
    exec(`open http://localhost:${PORT}`, (err) => {
        if (err) {
            console.error('Failed to open browser automatically:', err.message);
        }
    });
});
