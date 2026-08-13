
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

// macOS Storage Visualizer & System Doctor - Frontend Application Controller

// Global App State
const state = {
    disk: null,
    apps: [],
    brew: { installed: false, packages: [], outdated: [] },
    runtimes: [],
    binaries: [],
    nodeModules: [],
    duplicates: {},
    junkItems: [],
    logs: [],
    
    // File Finder state
    largeFiles: { 'over5gb': [], '1to5gb': [], '500mbto1gb': [], '50mbto500mb': [] },
    installers: [],
    
    // Selections
    selectedNodeModules: new Set(),
    selectedDuplicates: new Set(),
    selectedJunk: new Set(),
    selectedOver5gb: new Set(),
    selected1to5gb: new Set(),
    selectedInstallers: new Set(),
    
    activeTab: 'dashboard',
    isScanning: false,
    currentScanType: null,
    
    // Scanner configuration path
    scanScopePath: ''
};

// DOM Elements
const elements = {
    body: document.body,
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    pageTitle: document.getElementById('page-title'),
    pageSubtitle: document.getElementById('page-subtitle'),
    scanAllBtn: document.getElementById('scan-all-btn'),
    optimizeBtn: document.getElementById('optimize-btn'),
    navItems: document.querySelectorAll('.nav-item'),
    tabContents: document.querySelectorAll('.tab-content'),
    
    // Scan progress bar
    scanStatusContainer: document.getElementById('scan-status-container'),
    scanStatusText: document.getElementById('scan-status-text'),
    scanStatusPercent: document.getElementById('scan-status-percent'),
    scanStatusProgress: document.getElementById('scan-status-progress'),
    
    // Dashboard Stats
    statDiskUsed: document.getElementById('stat-disk-used'),
    statDiskTotal: document.getElementById('stat-disk-total'),
    statCleanable: document.getElementById('stat-cleanable'),
    statOutdated: document.getElementById('stat-outdated'),
    statRuntimes: document.getElementById('stat-runtimes'),
    
    // Dashboard Gauge
    gaugeFill: document.getElementById('gauge-fill'),
    gaugePercentText: document.getElementById('gauge-percent-text'),
    legendUsed: document.getElementById('legend-used'),
    legendFree: document.getElementById('legend-free'),
    recommendationsList: document.getElementById('recommendations-list'),
    
    // Applications tab
    appsTableBody: document.getElementById('apps-table-body'),
    appsSearch: document.getElementById('apps-search'),
    appsFilterButtons: document.querySelectorAll('[data-filter]'),
    
    // Homebrew tab
    brewTableBody: document.getElementById('brew-table-body'),
    brewSearch: document.getElementById('brew-search'),
    brewCleanupBtn: document.getElementById('brew-cleanup-btn'),
    npmCacheBtn: document.getElementById('npm-cache-btn'),
    
    // Runtimes tab
    runtimeListContainer: document.getElementById('runtime-list-container'),
    binariesListContainer: document.getElementById('binaries-list-container'),
    binSearch: document.getElementById('bin-search'),
    
    // Deep Clean tab
    scanPathInput: document.getElementById('scan-path-input'),
    deepScanBtn: document.getElementById('deep-scan-btn'),
    nodeModulesListBody: document.getElementById('node-modules-list-body'),
    selectAllNodeModules: document.getElementById('select-all-node-modules'),
    deleteSelectedNodeModulesBtn: document.getElementById('delete-selected-node-modules-btn'),
    duplicatesListContainer: document.getElementById('duplicates-list-container'),
    deleteSelectedDuplicatesBtn: document.getElementById('delete-selected-duplicates-btn'),
    
    // Junk Cleaner tab
    scanJunkBtn: document.getElementById('scan-junk-btn'),
    cleanJunkBtn: document.getElementById('clean-junk-btn'),
    junkTableBody: document.getElementById('junk-table-body'),
    selectAllJunk: document.getElementById('select-all-junk'),
    
    // Terminal console
    terminalDrawer: document.getElementById('terminal-drawer'),
    terminalHeaderBar: document.getElementById('terminal-header-bar'),
    toggleTerminalBtn: document.getElementById('toggle-terminal-btn'),
    clearTerminalBtn: document.getElementById('clear-terminal-btn'),
    terminalConsoleBody: document.getElementById('terminal-console-body'),
    
    // File Finder tab
    scanFilefinderBtn: document.getElementById('scan-filefinder-btn'),
    deleteOver5gbBtn: document.getElementById('delete-over5gb-btn'),
    delete1to5gbBtn: document.getElementById('delete-1to5gb-btn'),
    deleteInstallersBtn: document.getElementById('delete-installers-btn'),
    selectAllOver5gb: document.getElementById('select-all-over5gb'),
    selectAll1to5gb: document.getElementById('select-all-1to5gb'),
    selectAllInstallers: document.getElementById('select-all-installers'),
    over5gbList: document.getElementById('over5gb-list'),
    '1to5gbList': document.getElementById('1to5gb-list'),
    installersList: document.getElementById('installers-list'),
    
    // Confirmation modal
    confirmModal: document.getElementById('confirm-modal'),
    modalTitle: document.getElementById('modal-title'),
    modalMessage: document.getElementById('modal-message'),
    modalCancelBtn: document.getElementById('modal-cancel-btn'),
    modalConfirmBtn: document.getElementById('modal-confirm-btn')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
    setupTheme();
    setupNavigation();
    setupTerminal();
    setupDeepCleanCheckboxes();
    setupJunkCheckboxes();
    setupEventHandlers();
    
    // Connect to Server-Sent Events for live progress logs
    connectProgressSSE();
    
    // Load initial system stats
    loadDiskInfo();
    
    // Fetch and display app version
    try {
        const version = await window.electronAPI.getAppVersion();
        const versionTag = document.querySelector('.version-tag');
        if (versionTag) versionTag.textContent = `v${version}`;
    } catch (e) {
        console.error('Failed to get app version:', e);
    }
    
    // Start background logs polling
    setInterval(pollTerminalLogs, 1500);
});

// Theme Management
function setupTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'light') {
        elements.body.classList.remove('dark-theme');
        elements.body.classList.add('light-theme');
    }
    
    elements.themeToggleBtn.addEventListener('click', () => {
        if (elements.body.classList.contains('dark-theme')) {
            elements.body.classList.remove('dark-theme');
            elements.body.classList.add('light-theme');
            localStorage.setItem('theme', 'light');
        } else {
            elements.body.classList.remove('light-theme');
            elements.body.classList.add('dark-theme');
            localStorage.setItem('theme', 'dark');
        }
    });
}

// Sidebar Toggle
function setupSidebarToggle() {
    const sidebar = document.getElementById('sidebar');
    const toggleBtn = document.getElementById('sidebar-toggle-btn');
    if (toggleBtn && sidebar) {
        const savedState = localStorage.getItem('sidebarCollapsed');
        if (savedState === 'true') sidebar.classList.add('collapsed');
        
        toggleBtn.addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            localStorage.setItem('sidebarCollapsed', sidebar.classList.contains('collapsed'));
        });
    }
}

// Navigation Tab Management
function setupNavigation() {
    elements.navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const tabName = item.getAttribute('data-tab');
            
            // Toggle active menu link
            elements.navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            
            // Toggle active tab panel
            elements.tabContents.forEach(content => content.classList.remove('active'));
            document.getElementById(`tab-${tabName}`).classList.add('active');
            
            state.activeTab = tabName;
            
            // Update Page Header Titles
            updateHeaderTitles(tabName);
        });
    });
}

function updateHeaderTitles(tab) {
    const titles = {
        dashboard: { title: 'Dashboard', sub: 'Overall health and disk allocation status' },
        apps: { title: 'Applications', sub: 'Inspect sizes, app sources, and unused software' },
        brew: { title: 'Package Managers', sub: 'Manage Homebrew dependencies, caches, and global configurations' },
        envs: { title: 'Runtimes & Binaries', sub: 'Track environment versions, virtualenvs, and CLI utilities' },
        junk: { title: 'Junk Cleaner', sub: 'Scan and clean application caches, logs, browser data, and build artifacts' },
        deepclean: { title: 'Deep Clean', sub: 'Scan folders for redundant node_modules and duplicate files' },
        filefinder: { title: 'File Finder', sub: 'Find large files and forgotten installers (.pkg, .dmg)' }
    };
    
    if (titles[tab]) {
        elements.pageTitle.textContent = titles[tab].title;
        elements.pageSubtitle.textContent = titles[tab].sub;
    }
}

// Collapsible Terminal Console Logger
function setupTerminal() {
    elements.terminalHeaderBar.addEventListener('click', (e) => {
        // Prevent toggling if user clicks clear button
        if (e.target.closest('#clear-terminal-btn')) return;
        elements.terminalDrawer.classList.toggle('collapsed');
    });
    
    elements.clearTerminalBtn.addEventListener('click', () => {
        elements.terminalConsoleBody.innerHTML = '<div class="terminal-line system-msg">[Console Cleared]</div>';
    });
}

// Event handlers setting
function setupEventHandlers() {
    // Scan and Optimize buttons
    elements.scanAllBtn.addEventListener('click', runFullScan);
    elements.optimizeBtn.addEventListener('click', optimizeSystem);
    
    // Quick Actions
    elements.brewCleanupBtn.addEventListener('click', () => runCleanAction('brew-cleanup'));
    elements.npmCacheBtn.addEventListener('click', () => runCleanAction('npm-cache'));
    
    // Search Filters
    elements.appsSearch.addEventListener('input', renderApps);
    elements.brewSearch.addEventListener('input', renderBrew);
    elements.binSearch.addEventListener('input', renderRuntimes);
    
    // App Category Filter Buttons
    elements.appsFilterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.appsFilterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderApps();
        });
    });
    
    // Deep Clean Button
    elements.deepScanBtn.addEventListener('click', runDeepScan);
    
    // File Finder Buttons
    elements.scanFilefinderBtn.addEventListener('click', runFileFinderScan);
    setupFileFinderListEvents('over5gb', elements.selectAllOver5gb, elements.deleteOver5gbBtn, state.largeFiles.over5gb, state.selectedOver5gb);
    setupFileFinderListEvents('1to5gb', elements.selectAll1to5gb, elements.delete1to5gbBtn, state.largeFiles['1to5gb'], state.selected1to5gb);
    setupFileFinderListEvents('installers', elements.selectAllInstallers, elements.deleteInstallersBtn, state.installers, state.selectedInstallers);
    
    // Junk Cleaner Buttons
    elements.scanJunkBtn.addEventListener('click', scanJunkFiles);
    elements.cleanJunkBtn.addEventListener('click', cleanSelectedJunk);

    // Auto-scan on launch
    setTimeout(() => {
        if (elements.scanAllBtn) elements.scanAllBtn.click();
    }, 500);
    
    // Sidebar toggle
    setupSidebarToggle();
}

// Modal Dialog Helpers
function confirmAction(title, message, onConfirm) {
    elements.modalTitle.textContent = title;
    elements.modalMessage.textContent = message;
    elements.confirmModal.style.display = 'flex';
    
    const handleConfirm = () => {
        onConfirm();
        closeModal();
    };
    
    const closeModal = () => {
        elements.confirmModal.style.display = 'none';
        elements.modalConfirmBtn.removeEventListener('click', handleConfirm);
        elements.modalCancelBtn.removeEventListener('click', closeModal);
    };
    
    elements.modalConfirmBtn.addEventListener('click', handleConfirm);
    elements.modalCancelBtn.addEventListener('click', closeModal);
}

// Connect to Server-Sent Events (SSE) progress streams
function connectProgressSSE() {
    const sse = new EventSource('/api/scan-progress');
    
    sse.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (data.status && data.status !== 'connected') {
                updateProgressBar(data.message, data.percentage);
            }
        } catch (e) {
            console.error('SSE Message parsing failed:', e);
        }
    };
    
    sse.onerror = () => {
        console.warn('SSE connection lost, attempting reconnect in 10s...');
        sse.close();
        setTimeout(connectProgressSSE, 10000);
    };
}

function updateProgressBar(message, percentage) {
    if (percentage !== null) {
        elements.scanStatusContainer.style.display = 'block';
        elements.scanStatusText.textContent = message;
        elements.scanStatusPercent.textContent = `${percentage}%`;
        elements.scanStatusProgress.style.width = `${percentage}%`;
        
        if (percentage >= 100) {
            setTimeout(() => {
                elements.scanStatusContainer.style.display = 'none';
            }, 3000);
        }
    }
}

// Fetch Terminal Logs from backend
async function pollTerminalLogs() {
    try {
        const res = await fetch('/api/logs');
        if (!res.ok) return;
        const logs = await res.json();
        
        // Only re-render if log counts changed
        if (logs.length !== state.logs.length) {
            state.logs = logs;
            renderTerminalLogs();
        }
    } catch (e) {
        // Silently catch server connection errors during boots
    }
}

function renderTerminalLogs() {
    elements.terminalConsoleBody.innerHTML = '';
    state.logs.forEach(log => {
        const line = document.createElement('div');
        line.className = `terminal-line ${log.type}`;
        line.textContent = `[${log.time}] ${log.text}`;
        elements.terminalConsoleBody.appendChild(line);
    });
    // Scroll to bottom of terminal
    elements.terminalConsoleBody.scrollTop = elements.terminalConsoleBody.scrollHeight;
}

// API Loader: Disk Space Info
async function loadDiskInfo() {
    try {
        const res = await fetch('/api/disk');
        if (!res.ok) throw new Error('Failed to load disk info');
        const data = await res.json();
        state.disk = data;
        
        // Update stats
        elements.statDiskUsed.textContent = `${data.usedGB} GB`;
        elements.statDiskTotal.textContent = `${data.sizeGB} GB`;
        elements.legendUsed.textContent = `${data.usedGB} GB`;
        elements.legendFree.textContent = `${data.availGB} GB`;
        
        // Default deep scan path to home directory if not set
        if (!state.scanScopePath) {
            state.scanScopePath = data.homeDir;
            elements.scanPathInput.value = data.homeDir;
        }
        
        // Update Radial Gauge Chart
        const percentage = Math.round((data.usedGB / data.sizeGB) * 100);
        elements.gaugePercentText.textContent = `${percentage}%`;
        
        // Standard circle circumference is 2 * PI * r = 2 * 3.14159 * 85 = 534px
        const offset = 534 - (percentage / 100) * 534;
        elements.gaugeFill.style.strokeDashoffset = offset;
        
        updateRecommendations();
    } catch (e) {
        console.error(e);
        elements.statDiskUsed.textContent = 'Err';
    }
}

// Trigger Full Scanning Pipeline
async function runFullScan() {
    if (state.isScanning) return;
    state.isScanning = true;
    elements.scanAllBtn.disabled = true;
    
    try {
        updateProgressBar('Initializing global scanning...', 5);
        
        // 1. Fetch Disk Info
        await loadDiskInfo();
        
        // 2. Scan Apps
        updateProgressBar('Scanning application folders...', 15);
        const appsRes = await fetch('/api/scan-apps');
        state.apps = appsRes.ok ? await appsRes.json() : [];
        renderApps();
        
        // 3. Scan Brew
        updateProgressBar('Reading Homebrew formula directory...', 40);
        const brewRes = await fetch('/api/scan-brew');
        state.brew = brewRes.ok ? await brewRes.json() : { installed: false, packages: [], outdated: [] };
        renderBrew();
        
        // 4. Scan Developer Runtimes and Local bins
        updateProgressBar('Searching for multiple runtimes & SDKs...', 70);
        const envsRes = await fetch('/api/scan-envs');
        state.runtimes = envsRes.ok ? await envsRes.json() : [];
        
        const binRes = await fetch('/api/scan-bin');
        state.binaries = binRes.ok ? await binRes.json() : [];
        renderRuntimes();
        
        // 5. Scan Junk Files
        updateProgressBar('Scanning junk caches, logs, and build artifacts...', 85);
        const junkRes = await fetch('/api/scan-junk');
        state.junkItems = junkRes.ok ? await junkRes.json() : [];
        state.selectedJunk.clear();
        renderJunkTable();
        
        updateProgressBar('System analysis completed successfully!', 100);
        
        // Re-calculate health score
        updateRecommendations();
    } catch (e) {
        console.error('Scan pipeline crashed:', e);
        updateProgressBar('Scan aborted due to an error.', 100);
    } finally {
        state.isScanning = false;
        elements.scanAllBtn.disabled = false;
    }
}

// Render Applications List with sorting & filtering
function renderApps() {
    const filter = document.querySelector('.btn-filter.active').getAttribute('data-filter');
    const search = elements.appsSearch.value.toLowerCase();
    
    // Sort applications by size descending
    let filteredApps = [...state.apps].sort((a, b) => b.sizeMB - a.sizeMB);
    
    // Apply search filter
    if (search) {
        filteredApps = filteredApps.filter(app => app.name.toLowerCase().includes(search));
    }
    
    // Apply tab category filters
    if (filter === 'web') {
        filteredApps = filteredApps.filter(app => !app.isAppStore);
    } else if (filter === 'appstore') {
        filteredApps = filteredApps.filter(app => app.isAppStore);
    } else if (filter === 'unused') {
        // App is unused if not opened in last 90 days
        const ninetyDaysAgo = new Date();
        ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
        
        filteredApps = filteredApps.filter(app => {
            if (app.lastUsed === 'Unknown') return true; // Classify as possibly unused
            const lastUsedDate = new Date(app.lastUsed);
            return lastUsedDate < ninetyDaysAgo;
        });
    }
    
    elements.appsTableBody.innerHTML = '';
    
    if (filteredApps.length === 0) {
        elements.appsTableBody.innerHTML = `
            <tr>
                <td colspan="5" class="table-loading">No applications matching current filters found.</td>
            </tr>`;
        return;
    }
    
    filteredApps.forEach(app => {
        const row = document.createElement('tr');
        
        // Extract first letter for default stub icon
        const initial = app.name ? app.name.charAt(0).toUpperCase() : 'A';
        const formattedDate = app.lastUsed === 'Unknown' ? 'Never or Unknown' : new Date(app.lastUsed).toLocaleDateString();
        const sourceBadge = app.isAppStore 
            ? '<span class="badge badge-mas">App Store</span>' 
            : '<span class="badge badge-web">Web Download</span>';
            
        row.innerHTML = `
            <td>
                <div class="app-info-row">
                    <div class="app-icon-stub">${initial}</div>
                    <div class="app-details">
                        <strong>${app.name}</strong>
                        <span class="app-path">${app.path}</span>
                    </div>
                </div>
            </td>
            <td>${sourceBadge}</td>
            <td>${formattedDate}</td>
            <td><strong>${app.sizeMB >= 1024 ? (app.sizeMB/1024).toFixed(2) + ' GB' : app.sizeMB + ' MB'}</strong></td>
            <td style="text-align: right;">
                <button class="btn btn-secondary btn-sm bg-danger text-sm" onclick="uninstallApp('${app.path.replace(/'/g, "\\'")}', '${app.name}')">Uninstall</button>
            </td>
        `;
        elements.appsTableBody.appendChild(row);
    });
}

// Global functions for inline action items
window.uninstallApp = (appPath, appName) => {
    confirmAction(
        'Confirm App Uninstallation',
        `Are you sure you want to permanently delete the application "${appName}"? This deletes the app file located at ${appPath}.`,
        async () => {
            try {
                const res = await fetch('/api/clean', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'files', targets: [appPath] })
                });
                const result = await res.json();
                if (result.success && result.deleted.length > 0) {
                    state.apps = state.apps.filter(app => app.path !== appPath);
                    renderApps();
                    loadDiskInfo();
                } else {
                    alert(`Failed to delete app: ${result.failed[0]?.error || 'Unknown error'}`);
                }
            } catch (e) {
                alert(`Error deleting app: ${e.message}`);
            }
        }
    );
};

// Render Homebrew packages
function renderBrew() {
    const search = elements.brewSearch.value.toLowerCase();
    let packages = [...state.brew.packages].sort((a, b) => b.sizeMB - a.sizeMB);
    
    if (search) {
        packages = packages.filter(p => p.name.toLowerCase().includes(search));
    }
    
    // Update stats card for outdated brews
    elements.statOutdated.textContent = state.brew.outdated.length;
    
    elements.brewTableBody.innerHTML = '';
    
    if (!state.brew.installed) {
        elements.brewTableBody.innerHTML = `
            <tr>
                <td colspan="5" class="table-loading">Homebrew was not found installed on this macOS device.</td>
            </tr>`;
        return;
    }
    
    if (packages.length === 0) {
        elements.brewTableBody.innerHTML = `
            <tr>
                <td colspan="5" class="table-loading">No Homebrew packages found.</td>
            </tr>`;
        return;
    }
    
    packages.forEach(pkg => {
        const isOutdated = state.brew.outdated.includes(pkg.name);
        const statusBadge = isOutdated 
            ? '<span class="badge badge-warning">Update Available</span>'
            : '<span class="badge badge-mas">Up to date</span>';
            
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${pkg.name}</strong></td>
            <td>${pkg.version}</td>
            <td>${statusBadge}</td>
            <td><strong>${pkg.sizeMB} MB</strong></td>
            <td style="text-align: right;">
                <button class="btn btn-secondary btn-sm bg-danger text-sm" onclick="uninstallBrewFormula('${pkg.name}')">Uninstall</button>
            </td>
        `;
        elements.brewTableBody.appendChild(row);
    });
}

window.uninstallBrewFormula = (formulaName) => {
    confirmAction(
        'Confirm Brew Uninstall',
        `Are you sure you want to run "brew uninstall ${formulaName}"?`,
        async () => {
            try {
                updateProgressBar(`Uninstalling Brew package ${formulaName}...`, 50);
                const res = await fetch('/api/clean', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'brew', targets: [formulaName] })
                });
                const result = await res.json();
                updateProgressBar('Uninstallation complete!', 100);
                
                if (result.success) {
                    state.brew.packages = state.brew.packages.filter(p => p.name !== formulaName);
                    state.brew.outdated = state.brew.outdated.filter(n => n !== formulaName);
                    renderBrew();
                    loadDiskInfo();
                } else {
                    alert(`Brew uninstall failed: ${result.error}`);
                }
            } catch (e) {
                alert(`Error: ${e.message}`);
                updateProgressBar('Operation failed', 100);
            }
        }
    );
};

// Render Developer Runtimes & Local Binaries lists
function renderRuntimes() {
    // 1. Runtimes List
    elements.runtimeListContainer.innerHTML = '';
    
    // Update stats count
    elements.statRuntimes.textContent = state.runtimes.length;
    
    if (state.runtimes.length === 0) {
        elements.runtimeListContainer.innerHTML = '<div class="empty-state">No runtimes (Python/Java) detected. Run a scan to discover them.</div>';
    } else {
        state.runtimes.forEach(rt => {
            const item = document.createElement('div');
            item.className = 'runtime-item';
            
            const colorClass = rt.type.includes('Python') ? 'badge-web' : 'badge-mas';
            
            item.innerHTML = `
                <div class="runtime-title-row">
                    <span class="runtime-name">${rt.name}</span>
                    <span class="badge ${colorClass}">${rt.type}</span>
                </div>
                <div class="binary-meta">Version: ${rt.version}</div>
                <div class="runtime-path">${rt.path}</div>
            `;
            elements.runtimeListContainer.appendChild(item);
        });
    }
    
    // 2. Local Binaries List
    const search = elements.binSearch.value.toLowerCase();
    let bins = [...state.binaries].sort((a, b) => b.sizeKB - a.sizeKB);
    
    if (search) {
        bins = bins.filter(b => b.name.toLowerCase().includes(search));
    }
    
    elements.binariesListContainer.innerHTML = '';
    
    if (bins.length === 0) {
        elements.binariesListContainer.innerHTML = '<div class="empty-state">No binaries matching search query found.</div>';
        return;
    }
    
    bins.forEach(bin => {
        const item = document.createElement('div');
        item.className = 'binary-item';
        
        let pathLine = bin.path;
        if (bin.isSymlink) {
            pathLine += ` &rarr; <span class="text-gradient">${bin.linkTarget}</span>`;
        }
        
        item.innerHTML = `
            <div class="binary-title-row">
                <strong>${bin.name}</strong>
                <span class="badge badge-web">${bin.isSymlink ? 'Symlink' : 'Binary'}</span>
            </div>
            <div class="binary-meta">Size: ${bin.sizeKB} KB</div>
            <div class="binary-path">${pathLine}</div>
        `;
        elements.binariesListContainer.appendChild(item);
    });
}

// Deep clean scanner (node_modules & Duplicates)
async function runDeepScan() {
    const scanPath = elements.scanPathInput.value.trim();
    if (!scanPath) {
        alert('Please specify a scan path.');
        return;
    }
    
    state.scanScopePath = scanPath;
    elements.deepScanBtn.disabled = true;
    
    try {
        // 1. Scan Node Modules
        updateProgressBar('Searching for node_modules in projects...', 10);
        elements.nodeModulesListBody.innerHTML = `<tr><td colspan="4" class="table-loading">Searching for node_modules under ${scanPath}...</td></tr>`;
        
        const nmRes = await fetch(`/api/scan-node-modules?path=${encodeURIComponent(scanPath)}`);
        state.nodeModules = nmRes.ok ? await nmRes.json() : [];
        state.selectedNodeModules.clear();
        renderNodeModules();
        
        // 2. Scan Duplicates
        updateProgressBar('Scanning directory for duplicate files...', 50);
        elements.duplicatesListContainer.innerHTML = '<div class="empty-state">Hasing candidate files to find duplicates...</div>';
        
        const dupRes = await fetch(`/api/scan-duplicates?path=${encodeURIComponent(scanPath)}`);
        state.duplicates = dupRes.ok ? await dupRes.json() : {};
        state.selectedDuplicates.clear();
        renderDuplicates();
        
        updateProgressBar('Deep Scan completed!', 100);
        updateRecommendations();
    } catch (e) {
        alert(`Deep Scan failed: ${e.message}`);
        updateProgressBar('Deep Scan aborted.', 100);
    } finally {
        elements.deepScanBtn.disabled = false;
    }
}

// Render Node Modules Table
function renderNodeModules() {
    elements.nodeModulesListBody.innerHTML = '';
    elements.selectAllNodeModules.checked = false;
    elements.deleteSelectedNodeModulesBtn.disabled = true;
    
    if (state.nodeModules.length === 0) {
        elements.nodeModulesListBody.innerHTML = `
            <tr>
                <td colspan="4" class="table-loading">No node_modules folders found under the scan directory.</td>
            </tr>`;
        return;
    }
    
    state.nodeModules.forEach((nm, idx) => {
        const row = document.createElement('tr');
        const formattedDate = new Date(nm.lastModified).toLocaleDateString();
        
        row.innerHTML = `
            <td><input type="checkbox" class="nm-checkbox" data-path="${nm.path.replace(/"/g, '&quot;')}" ${state.selectedNodeModules.has(nm.path) ? 'checked' : ''}></td>
            <td><span class="app-path">${nm.path}</span></td>
            <td><strong>${nm.sizeMB} MB</strong></td>
            <td>${formattedDate}</td>
        `;
        elements.nodeModulesListBody.appendChild(row);
    });
    
    // Set checkbox event listeners
    const checkboxes = document.querySelectorAll('.nm-checkbox');
    checkboxes.forEach(cb => {
        cb.addEventListener('change', () => {
            const path = cb.getAttribute('data-path');
            if (cb.checked) {
                state.selectedNodeModules.add(path);
            } else {
                state.selectedNodeModules.delete(path);
            }
            updateDeleteSelectedButtonState('node-modules');
        });
    });
}

// Render Duplicate groups
function renderDuplicates() {
    elements.duplicatesListContainer.innerHTML = '';
    elements.deleteSelectedDuplicatesBtn.disabled = true;
    
    const hashes = Object.keys(state.duplicates);
    
    if (hashes.length === 0) {
        elements.duplicatesListContainer.innerHTML = '<div class="empty-state">No duplicate files found in selected path.</div>';
        return;
    }
    
    hashes.forEach(hash => {
        const group = state.duplicates[hash];
        const sizeMB = (group.sizeBytes / (1024 * 1024)).toFixed(2);
        
        const groupCard = document.createElement('div');
        groupCard.className = 'duplicate-group';
        
        let filesHtml = '';
        group.files.forEach(file => {
            const fileName = file.split('/').pop();
            filesHtml += `
                <div class="dup-file-row">
                    <input type="checkbox" class="dup-checkbox" data-path="${file.replace(/"/g, '&quot;')}" ${state.selectedDuplicates.has(file) ? 'checked' : ''}>
                    <div class="dup-file-path">
                        <strong>${fileName}</strong><br>
                        <span class="app-path">${file}</span>
                    </div>
                </div>
            `;
        });
        
        groupCard.innerHTML = `
            <div class="dup-group-header">
                <span>MD5 Group: <span class="app-path">${hash.substring(0, 8)}...</span></span>
                <span class="dup-size">${sizeMB} MB each</span>
            </div>
            <div class="dup-files-list">
                ${filesHtml}
            </div>
        `;
        
        elements.duplicatesListContainer.appendChild(groupCard);
    });
    
    // Set event listeners for checkboxes
    const checkboxes = document.querySelectorAll('.dup-checkbox');
    checkboxes.forEach(cb => {
        cb.addEventListener('change', () => {
            const path = cb.getAttribute('data-path');
            if (cb.checked) {
                state.selectedDuplicates.add(path);
            } else {
                state.selectedDuplicates.delete(path);
            }
            updateDeleteSelectedButtonState('duplicates');
        });
    });
}

function setupDeepCleanCheckboxes() {
    // Select all node modules checkbox toggle
    elements.selectAllNodeModules.addEventListener('change', () => {
        const isChecked = elements.selectAllNodeModules.checked;
        const checkboxes = document.querySelectorAll('.nm-checkbox');
        
        state.selectedNodeModules.clear();
        checkboxes.forEach(cb => {
            cb.checked = isChecked;
            const path = cb.getAttribute('data-path');
            if (isChecked) {
                state.selectedNodeModules.add(path);
            }
        });
        updateDeleteSelectedButtonState('node-modules');
    });
    
    // Delete Selected buttons event listners
    elements.deleteSelectedNodeModulesBtn.addEventListener('click', () => {
        const targets = Array.from(state.selectedNodeModules);
        confirmAction(
            'Confirm Deletion',
            `Are you sure you want to permanently delete the selected ${targets.length} node_modules folders? This will clean up project dependencies.`,
            () => runBulkFileDeletion(targets, 'node-modules')
        );
    });
    
    elements.deleteSelectedDuplicatesBtn.addEventListener('click', () => {
        const targets = Array.from(state.selectedDuplicates);
        confirmAction(
            'Confirm Deletion',
            `Are you sure you want to delete the selected ${targets.length} duplicate files?`,
            () => runBulkFileDeletion(targets, 'duplicates')
        );
    });
}

function updateDeleteSelectedButtonState(type) {
    if (type === 'node-modules') {
        const hasSelection = state.selectedNodeModules.size > 0;
        elements.deleteSelectedNodeModulesBtn.disabled = !hasSelection;
        elements.deleteSelectedNodeModulesBtn.textContent = hasSelection 
            ? `Delete Selected (${state.selectedNodeModules.size})` 
            : 'Delete Selected';
    } else if (type === 'duplicates') {
        const hasSelection = state.selectedDuplicates.size > 0;
        elements.deleteSelectedDuplicatesBtn.disabled = !hasSelection;
        elements.deleteSelectedDuplicatesBtn.textContent = hasSelection 
            ? `Delete Selected (${state.selectedDuplicates.size})` 
            : 'Delete Selected';
    }
}

// Bulk File Deletion helper
async function runBulkFileDeletion(paths, type) {
    updateProgressBar('Deleting files...', 30);
    try {
        const res = await fetch('/api/clean', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'files', targets: paths })
        });
        
        const result = await res.json();
        updateProgressBar('Files deleted!', 100);
        
        if (result.success) {
            // Update lists and counts
            if (type === 'node-modules') {
                state.nodeModules = state.nodeModules.filter(nm => !result.deleted.includes(nm.path));
                state.selectedNodeModules.clear();
                renderNodeModules();
            } else if (type === 'duplicates') {
                // Update file groups
                const hashes = Object.keys(state.duplicates);
                hashes.forEach(hash => {
                    state.duplicates[hash].files = state.duplicates[hash].files.filter(f => !result.deleted.includes(f));
                    if (state.duplicates[hash].files.length <= 1) {
                        delete state.duplicates[hash];
                    }
                });
                state.selectedDuplicates.clear();
                renderDuplicates();
            } else if (['over5gb', '1to5gb'].includes(type)) {
                state.largeFiles[type] = state.largeFiles[type].filter(f => !result.deleted.includes(f.path));
                if (type === 'over5gb') state.selectedOver5gb.clear();
                else state.selected1to5gb.clear();
                renderFileFinderList(type);
            } else if (type === 'installers') {
                state.installers = state.installers.filter(f => !result.deleted.includes(f.path));
                state.selectedInstallers.clear();
                renderFileFinderList('installers');
            }
            
            // Reload disk values
            loadDiskInfo();
        } else {
            alert('Failed to delete some paths.');
        }
    } catch (e) {
        alert(`Error: ${e.message}`);
        updateProgressBar('Operation failed', 100);
    }
}

// Quick clean actions (e.g. brew-cleanup, npm-cache)
async function runCleanAction(actionType) {
    let actionTitle = 'Clean NPM Cache';
    let actionMsg = 'Are you sure you want to run "npm cache clean --force"?';
    if (actionType === 'brew-cleanup') {
        actionTitle = 'Homebrew Cleanup';
        actionMsg = 'Are you sure you want to clean Homebrew packages? This deletes obsolete cellar downloads and lock files.';
    }
    
    confirmAction(actionTitle, actionMsg, async () => {
        updateProgressBar('Running optimization routine...', 30);
        try {
            const res = await fetch('/api/clean', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: actionType, targets: [] })
            });
            const result = await res.json();
            updateProgressBar('Routine finished successfully!', 100);
            
            if (result.success) {
                alert(result.output || 'Cleanup completed successfully!');
                loadDiskInfo();
            } else {
                alert(`Optimization failed: ${result.error}`);
            }
        } catch (e) {
            alert(`Error running cleanup: ${e.message}`);
            updateProgressBar('Routine aborted.', 100);
        }
    });
}

// System doctor calculations and recommendations list UI updates
function updateRecommendations() {
    const list = elements.recommendationsList;
    list.innerHTML = '';
    
    const recs = [];
    let totalCleanableMB = 0;
    
    // 1. Homebrew outdated packages
    if (state.brew.installed && state.brew.outdated.length > 0) {
        recs.push({
            title: `${state.brew.outdated.length} Outdated Formulas`,
            desc: `Updates available for Homebrew formula: ${state.brew.outdated.slice(0, 3).join(', ')}${state.brew.outdated.length > 3 ? '...' : ''}.`,
            icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`,
            actionText: 'View Packages',
            action: () => document.querySelector('[data-tab="brew"]').click()
        });
    }
    
    // 2. Unused apps
    const unusedAppsCount = state.apps.filter(app => {
        if (app.lastUsed === 'Unknown') return false;
        const ninetyDaysAgo = new Date();
        ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
        return new Date(app.lastUsed) < ninetyDaysAgo;
    }).length;
    
    if (unusedAppsCount > 0) {
        recs.push({
            title: `${unusedAppsCount} Unused Applications`,
            desc: `Identified applications that haven't been launched in over 90 days.`,
            icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#3b82f6" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="m9 12 2 2 4-4"/></svg>`,
            actionText: 'Inspect Unused',
            action: () => {
                document.querySelector('[data-tab="apps"]').click();
                document.querySelector('[data-filter="unused"]').click();
            }
        });
    }
    
    // 3. Node Modules bloat
    const totalNMSizeMB = state.nodeModules.reduce((acc, nm) => acc + nm.sizeMB, 0);
    if (totalNMSizeMB > 0) {
        totalCleanableMB += totalNMSizeMB;
        recs.push({
            title: `Redundant node_modules (${totalNMSizeMB.toFixed(0)} MB)`,
            desc: `Found ${state.nodeModules.length} project dependencies folders. Clean them to reclaim space.`,
            icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#a855f7" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
            actionText: 'Reclaim Space',
            action: () => document.querySelector('[data-tab="deepclean"]').click()
        });
    }
    
    // 4. Duplicate files
    const duplicateHashes = Object.keys(state.duplicates);
    let totalDupBytes = 0;
    let dupCount = 0;
    duplicateHashes.forEach(hash => {
        const group = state.duplicates[hash];
        // The first file is kept, others are duplicates
        totalDupBytes += group.sizeBytes * (group.files.length - 1);
        dupCount += (group.files.length - 1);
    });
    
    if (dupCount > 0) {
        const dupSizeMB = totalDupBytes / (1024 * 1024);
        totalCleanableMB += dupSizeMB;
        recs.push({
            title: `Duplicate Files Found (${dupSizeMB.toFixed(1)} MB)`,
            desc: `${dupCount} duplicate copies located. We keep the original and let you clean others safely.`,
            icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#f43f5e" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
            actionText: 'Clean Duplicates',
            action: () => document.querySelector('[data-tab="deepclean"]').click()
        });
    }
    
    // 5. Junk files (caches, logs, build artifacts)
    const totalJunkMB = state.junkItems.reduce((acc, item) => acc + item.sizeMB, 0);
    if (totalJunkMB > 50) {
        totalCleanableMB += totalJunkMB;
        const junkStr = totalJunkMB >= 1024 ? (totalJunkMB / 1024).toFixed(2) + ' GB' : totalJunkMB.toFixed(0) + ' MB';
        recs.push({
            title: `System Junk Files (${junkStr})`,
            desc: `Application caches, logs, Xcode build data, and package manager caches detected.`,
            icon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#ef4444" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
            actionText: 'Clean Junk',
            action: () => document.querySelector('[data-tab="junk"]').click()
        });
    }
    
    // Update cleanable statistics value
    elements.statCleanable.textContent = totalCleanableMB >= 1024 
        ? `${(totalCleanableMB/1024).toFixed(2)} GB` 
        : `${totalCleanableMB.toFixed(0)} MB`;
    
    if (recs.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="#10b981" stroke-width="1.5">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3"/>
                </svg>
                <p>System Doctor says: Storage looks healthy! No immediate suggestions.</p>
            </div>`;
        return;
    }
    
    recs.forEach(rec => {
        const item = document.createElement('div');
        item.className = 'rec-item';
        
        item.innerHTML = `
            <div class="rec-icon">${rec.icon}</div>
            <div class="rec-details">
                <div class="rec-title">${rec.title}</div>
                <div class="rec-desc">${rec.desc}</div>
            </div>
            <button class="btn btn-secondary btn-sm" id="rec-act-btn">${rec.actionText}</button>
        `;
        
        item.querySelector('#rec-act-btn').addEventListener('click', rec.action);
        list.appendChild(item);
    });
}

// Bulk Optimization handler
async function optimizeSystem() {
    confirmAction(
        'Trigger System Doctor Optimization',
        'This runs general cleanup routines, including Homebrew package caches, NPM cache cleanups, and will take you to Deep Clean if bloated dependencies or duplicate files are detected.',
        async () => {
            updateProgressBar('Starting system optimizations...', 10);
            
            // Clean npm cache
            updateProgressBar('Cleaning NPM Global Caches...', 30);
            await fetch('/api/clean', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'npm-cache', targets: [] })
            });
            
            // Clean brew
            if (state.brew.installed) {
                updateProgressBar('Cleaning Homebrew build caches...', 60);
                await fetch('/api/clean', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'brew-cleanup', targets: [] })
                });
            }
            
            updateProgressBar('Optimization finished! Recalculating storage...', 90);
            await loadDiskInfo();
            updateProgressBar('Optimized successfully!', 100);
            
            alert('Core system cache optimization completed successfully! If you want to clean up duplicate files or project dependencies, navigate to the Deep Clean tab.');
        }
    );
}

// ============================
// Junk Cleaner Functions
// ============================

async function scanJunkFiles() {
    elements.scanJunkBtn.disabled = true;
    elements.junkTableBody.innerHTML = '<tr><td colspan="5" class="table-loading">Scanning junk directories...</td></tr>';
    updateProgressBar('Scanning for junk files...', 10);
    
    try {
        const res = await fetch('/api/scan-junk');
        if (!res.ok) throw new Error('Junk scan API failed');
        state.junkItems = await res.json();
        state.selectedJunk.clear();
        renderJunkTable();
        updateProgressBar('Junk scan completed!', 100);
        updateRecommendations();
    } catch (e) {
        elements.junkTableBody.innerHTML = `<tr><td colspan="5" class="table-loading">Error: ${e.message}</td></tr>`;
        updateProgressBar('Junk scan failed.', 100);
    } finally {
        elements.scanJunkBtn.disabled = false;
    }
}

function renderJunkTable() {
    elements.junkTableBody.innerHTML = '';
    elements.selectAllJunk.checked = false;
    elements.cleanJunkBtn.disabled = true;
    
    if (state.junkItems.length === 0) {
        elements.junkTableBody.innerHTML = '<tr><td colspan="5" class="table-loading">No junk categories found.</td></tr>';
        return;
    }
    
    // Icons for each junk category
    const icons = {
        'app-caches': '🗂️',
        'app-logs': '📝',
        'xcode-derived': '🔨',
        'brew-cache': '🍺',
        'npm-cache': '📦',
        'browser-cache': '🌐'
    };
    
    state.junkItems.forEach(item => {
        const row = document.createElement('tr');
        const sizeStr = item.sizeMB >= 1024 
            ? (item.sizeMB / 1024).toFixed(2) + ' GB' 
            : item.sizeMB.toFixed(1) + ' MB';
        const icon = icons[item.id] || '📁';
        const isChecked = state.selectedJunk.has(item.id);
        const sizeClass = item.sizeMB > 500 ? 'badge badge-danger' : (item.sizeMB > 100 ? 'badge badge-warning' : '');
        
        row.innerHTML = `
            <td><input type="checkbox" class="junk-checkbox" data-id="${item.id}" ${isChecked ? 'checked' : ''} ${item.sizeMB === 0 ? 'disabled' : ''}></td>
            <td>
                <div class="app-info-row">
                    <div class="app-icon-stub">${icon}</div>
                    <strong>${item.name}</strong>
                </div>
            </td>
            <td><span class="app-path">${item.path}</span></td>
            <td style="max-width: 280px; font-size: 0.8rem; color: var(--text-secondary);">${item.desc}</td>
            <td><strong ${sizeClass ? `class="${sizeClass}"` : ''}>${sizeStr}</strong></td>
        `;
        elements.junkTableBody.appendChild(row);
    });
    
    // Bind checkbox events
    document.querySelectorAll('.junk-checkbox').forEach(cb => {
        cb.addEventListener('change', () => {
            const id = cb.getAttribute('data-id');
            if (cb.checked) {
                state.selectedJunk.add(id);
            } else {
                state.selectedJunk.delete(id);
            }
            updateJunkCleanButton();
        });
    });
}

function setupJunkCheckboxes() {
    elements.selectAllJunk.addEventListener('change', () => {
        const isChecked = elements.selectAllJunk.checked;
        state.selectedJunk.clear();
        
        document.querySelectorAll('.junk-checkbox').forEach(cb => {
            if (!cb.disabled) {
                cb.checked = isChecked;
                if (isChecked) {
                    state.selectedJunk.add(cb.getAttribute('data-id'));
                }
            }
        });
        updateJunkCleanButton();
    });
}

function updateJunkCleanButton() {
    const hasSelection = state.selectedJunk.size > 0;
    elements.cleanJunkBtn.disabled = !hasSelection;
    
    if (hasSelection) {
        // Calculate total cleanable size
        let totalMB = 0;
        state.junkItems.forEach(item => {
            if (state.selectedJunk.has(item.id)) {
                totalMB += item.sizeMB;
            }
        });
        const sizeStr = totalMB >= 1024 ? (totalMB / 1024).toFixed(2) + ' GB' : totalMB.toFixed(0) + ' MB';
        elements.cleanJunkBtn.textContent = `Clean Selected (${sizeStr})`;
    } else {
        elements.cleanJunkBtn.textContent = 'Clean Selected Junk';
    }
}

function cleanSelectedJunk() {
    const targets = Array.from(state.selectedJunk);
    
    // Calculate size for confirmation message
    let totalMB = 0;
    const names = [];
    state.junkItems.forEach(item => {
        if (state.selectedJunk.has(item.id)) {
            totalMB += item.sizeMB;
            names.push(item.name);
        }
    });
    const sizeStr = totalMB >= 1024 ? (totalMB / 1024).toFixed(2) + ' GB' : totalMB.toFixed(0) + ' MB';
    
    confirmAction(
        'Confirm Junk Cleanup',
        `This will permanently delete ${sizeStr} of junk data from: ${names.join(', ')}. Application caches will regenerate automatically. Logs and build artifacts will be permanently removed.`,
        async () => {
            updateProgressBar('Cleaning junk files...', 20);
            try {
                const res = await fetch('/api/clean', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'junk', targets })
                });
                const result = await res.json();
                
                if (result.success) {
                    updateProgressBar('Junk cleaned! Rescanning...', 70);
                    
                    // Re-scan to show updated sizes
                    state.selectedJunk.clear();
                    await scanJunkFiles();
                    await loadDiskInfo();
                    
                    updateProgressBar('Junk cleanup complete!', 100);
                } else {
                    alert('Some items failed to clean. Check the terminal log for details.');
                    updateProgressBar('Cleanup partially failed.', 100);
                }
            } catch (e) {
                alert(`Cleanup error: ${e.message}`);
                updateProgressBar('Cleanup failed.', 100);
            }
        }
    );
}

// ================= FILE FINDER SCANNER =================
async function runFileFinderScan() {
    if (state.isScanning) return;
    state.isScanning = true;
    state.currentScanType = 'filefinder';
    elements.scanFilefinderBtn.disabled = true;
    
    elements.scanStatusContainer.style.display = 'block';
    updateProgressBar('Initializing file scanner...', 5);
    
    // Reset lists
    ['over5gb', '1to5gb'].forEach(k => {
        state.largeFiles[k] = [];
    });
    state.installers = [];
    state.selectedOver5gb.clear();
    state.selected1to5gb.clear();
    state.selectedInstallers.clear();
    
    try {
        const res = await fetch(`/api/scan-file-finder`);
        if (res.ok) {
            const data = await res.json();
            state.largeFiles = data.largeFiles;
            state.installers = data.installers;
        }
        
        renderFileFinderList('over5gb');
        renderFileFinderList('1to5gb');
        renderFileFinderList('installers');
        
        updateProgressBar('File scan completed!', 100);
    } catch (e) {
        alert('Failed to run file scanner: ' + e.message);
        updateProgressBar('Scan failed', 100);
    } finally {
        state.isScanning = false;
        elements.scanFilefinderBtn.disabled = false;
        setTimeout(() => {
            if (!state.isScanning) elements.scanStatusContainer.style.display = 'none';
        }, 3000);
    }
}

function renderFileFinderList(type) {
    let dataList = [];
    let listEl = null;
    let selectedSet = null;
    let selectAllCheckbox = null;
    let btnEl = null;
    let unit = 'GB';
    
    if (type === 'over5gb') {
        dataList = state.largeFiles['over5gb'];
        listEl = elements.over5gbList;
        selectedSet = state.selectedOver5gb;
        selectAllCheckbox = elements.selectAllOver5gb;
        btnEl = elements.deleteOver5gbBtn;
    } else if (type === '1to5gb') {
        dataList = state.largeFiles['1to5gb'];
        listEl = elements['1to5gbList'];
        selectedSet = state.selected1to5gb;
        selectAllCheckbox = elements.selectAll1to5gb;
        btnEl = elements.delete1to5gbBtn;
    } else if (type === 'installers') {
        dataList = state.installers;
        listEl = elements.installersList;
        selectedSet = state.selectedInstallers;
        selectAllCheckbox = elements.selectAllInstallers;
        btnEl = elements.deleteInstallersBtn;
        unit = 'MB';
    }
    
    if (!listEl) return;
    listEl.innerHTML = '';
    selectAllCheckbox.checked = false;
    btnEl.disabled = true;
    
    if (dataList.length === 0) {
        listEl.innerHTML = `<tr><td colspan="4" class="table-loading">No items found.</td></tr>`;
        return;
    }
    
    dataList.forEach(item => {
        const row = document.createElement('tr');
        const sizeStr = unit === 'GB' ? (item.sizeMB / 1024).toFixed(2) : item.sizeMB.toFixed(1);
        
        row.innerHTML = `
            <td>
                <input type="checkbox" class="${type}-checkbox" data-path="${item.path.replace(/"/g, '&quot;')}" ${selectedSet.has(item.path) ? 'checked' : ''}>
            </td>
            <td><strong>${item.name}</strong></td>
            <td class="font-mono text-muted text-sm">${item.path}</td>
            <td>${sizeStr}</td>
        `;
        listEl.appendChild(row);
    });
    
    // Add individual checkbox listeners
    listEl.querySelectorAll(`.${type}-checkbox`).forEach(cb => {
        cb.addEventListener('change', (e) => {
            if (e.target.checked) selectedSet.add(e.target.dataset.path);
            else selectedSet.delete(e.target.dataset.path);
            updateFileFinderBtnState(type, btnEl, selectedSet);
            
            selectAllCheckbox.checked = selectedSet.size === dataList.length;
        });
    });
}

function updateFileFinderBtnState(type, btnEl, selectedSet) {
    btnEl.disabled = selectedSet.size === 0;
    btnEl.textContent = selectedSet.size > 0 ? `Delete Selected (${selectedSet.size})` : 'Delete Selected';
}

function setupFileFinderListEvents(type, selectAllCb, deleteBtn, getDataListRef, getSelectedSetRef) {
    if (!selectAllCb || !deleteBtn) return;
    
    selectAllCb.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        
        let dataList = type === 'installers' ? state.installers : state.largeFiles[type];
        let selectedSet = type === 'over5gb' ? state.selectedOver5gb : (type === 'installers' ? state.selectedInstallers : state.selected1to5gb);
        
        if (isChecked) {
            dataList.forEach(item => selectedSet.add(item.path));
        } else {
            selectedSet.clear();
        }
        
        renderFileFinderList(type);
        updateFileFinderBtnState(type, deleteBtn, selectedSet);
    });
    
    deleteBtn.addEventListener('click', () => {
        let selectedSet = type === 'over5gb' ? state.selectedOver5gb : (type === 'installers' ? state.selectedInstallers : state.selected1to5gb);
        const targets = Array.from(selectedSet);
        
        confirmAction(
            'Confirm Deletion',
            `Are you sure you want to permanently delete these ${targets.length} files?`,
            () => runBulkFileDeletion(targets, type)
        );
    });
}
