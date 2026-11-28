// CongéDesk - Local Network Discovery & Database Synchronization Service
const dgram = require('dgram');
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const db = require('./db.js');

const BROADCAST_PORT = 41234;
const DEFAULT_HTTP_PORT = 41235;
const BROADCAST_INTERVAL_MS = 3500;
const PEER_TIMEOUT_MS = 12000;

class SyncService {
  constructor() {
    this.deviceId = this._getOrCreateDeviceId();
    this.deviceName = os.hostname();
    this.httpPort = DEFAULT_HTTP_PORT;
    this.httpServer = null;
    this.udpSocket = null;
    this.broadcastTimer = null;
    this.cleanupTimer = null;
    this.peers = new Map(); // key: deviceId -> { deviceId, deviceName, ip, httpPort, stats, lastSeen }
  }

  _getOrCreateDeviceId() {
    try {
      const idFilePath = path.join(db.DATA_DIR, 'device_id.txt');
      if (fs.existsSync(idFilePath)) {
        const id = fs.readFileSync(idFilePath, 'utf8').trim();
        if (id) return id;
      }
      const newId = 'dev-' + Math.random().toString(36).substring(2, 10) + '-' + Date.now().toString(36);
      fs.writeFileSync(idFilePath, newId, 'utf8');
      return newId;
    } catch (e) {
      return 'dev-' + os.hostname() + '-' + Date.now();
    }
  }

  getLocalIPs() {
    const interfaces = os.networkInterfaces();
    const addresses = [];
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          addresses.push(iface.address);
        }
      }
    }
    return addresses.length > 0 ? addresses : ['127.0.0.1'];
  }

  // ----------------------------------------------------
  // HTTP SYNC SERVER
  // ----------------------------------------------------
  startHttpServer(port = DEFAULT_HTTP_PORT) {
    return new Promise((resolve) => {
      this.httpServer = http.createServer((req, res) => {
        // Enable CORS for local cross-origin if needed
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          res.end();
          return;
        }

        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

        if (req.method === 'GET' && url.pathname === '/api/status') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            app: 'congedesk',
            version: '1.0.3',
            deviceId: this.deviceId,
            deviceName: this.deviceName,
            platform: process.platform,
            stats: db.getDatabaseStats()
          }));
          return;
        }

        if (req.method === 'GET' && url.pathname === '/api/export') {
          try {
            const payload = db.exportDatabasePayload();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(payload));
          } catch (err) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        if (req.method === 'POST' && url.pathname === '/api/sync') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', () => {
            try {
              const data = JSON.parse(body);
              const result = db.mergeDatabasePayload(data);
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify(result));
            } catch (err) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ success: false, error: err.message }));
            }
          });
          return;
        }

        if (req.method === 'POST' && url.pathname === '/api/replace') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', () => {
            try {
              const data = JSON.parse(body);
              const result = db.replaceDatabasePayload(data);
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify(result));
            } catch (err) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ success: false, error: err.message }));
            }
          });
          return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not found' }));
      });

      this.httpServer.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          console.log(`Port ${port} in use, trying ${port + 1}...`);
          this.startHttpServer(port + 1).then(resolve);
        } else {
          console.error('HTTP Server Error:', err);
          resolve(false);
        }
      });

      this.httpServer.listen(port, '0.0.0.0', () => {
        this.httpPort = port;
        console.log(`CongéDesk HTTP Sync Server running on port ${this.httpPort}`);
        resolve(true);
      });
    });
  }

  // ----------------------------------------------------
  // UDP PEER DISCOVERY
  // ----------------------------------------------------
  startUdpDiscovery() {
    try {
      this.udpSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

      this.udpSocket.on('error', (err) => {
        console.warn('UDP Socket error:', err.message);
      });

      this.udpSocket.on('message', (msg, rinfo) => {
        try {
          const data = JSON.parse(msg.toString());
          if (data.app !== 'congedesk') return;

          // Don't add ourselves as a peer
          if (data.deviceId === this.deviceId) return;

          if (data.type === 'DISCOVER') {
            // Reply with an announce so they see us immediately
            this.sendBroadcast('ANNOUNCE');
            return;
          }

          if (data.type === 'ANNOUNCE') {
            this.peers.set(data.deviceId, {
              deviceId: data.deviceId,
              deviceName: data.deviceName || 'CongéDesk App',
              ip: rinfo.address,
              httpPort: data.httpPort || DEFAULT_HTTP_PORT,
              stats: data.stats || null,
              lastSeen: Date.now()
            });
          }
        } catch (e) {
          // ignore corrupted packets
        }
      });

      this.udpSocket.bind(BROADCAST_PORT, () => {
        try {
          this.udpSocket.setBroadcast(true);
        } catch (e) {
          console.warn('Could not set socket broadcast:', e.message);
        }
        // Broadcast discovery and start periodic heartbeat
        this.sendBroadcast('DISCOVER');
        this.sendBroadcast('ANNOUNCE');

        this.broadcastTimer = setInterval(() => {
          this.sendBroadcast('ANNOUNCE');
        }, BROADCAST_INTERVAL_MS);

        this.cleanupTimer = setInterval(() => {
          this._cleanupStalePeers();
        }, 5000);
      });
    } catch (err) {
      console.warn('Could not start UDP discovery socket:', err);
    }
  }

  restartNetwork() {
    try {
      if (this.broadcastTimer) clearInterval(this.broadcastTimer);
      if (this.cleanupTimer) clearInterval(this.cleanupTimer);
      if (this.udpSocket) {
        try { this.udpSocket.close(); } catch (e) {}
        this.udpSocket = null;
      }
      this.peers.clear();
      this.startUdpDiscovery();
      return true;
    } catch (e) {
      console.error('Error restarting sync network:', e);
      return false;
    }
  }

  sendBroadcast(type = 'ANNOUNCE') {
    if (!this.udpSocket) return;
    try {
      const stats = db.getDatabaseStats();
      const payload = Buffer.from(JSON.stringify({
        app: 'congedesk',
        type,
        deviceId: this.deviceId,
        deviceName: this.deviceName,
        httpPort: this.httpPort,
        stats,
        timestamp: Date.now()
      }));

      this.udpSocket.send(payload, 0, payload.length, BROADCAST_PORT, '255.255.255.255', (err) => {
        if (err && err.code !== 'ENETUNREACH') {
          // ignore transient broadcast errors
        }
      });
    } catch (e) {
      // ignore
    }
  }

  _cleanupStalePeers() {
    const now = Date.now();
    for (const [id, peer] of this.peers.entries()) {
      if (now - peer.lastSeen > PEER_TIMEOUT_MS) {
        this.peers.delete(id);
      }
    }
  }

  // ----------------------------------------------------
  // PUBLIC API FOR FRONTEND
  // ----------------------------------------------------
  async getDiscoveredPeers() {
    this._cleanupStalePeers();
    // Query active status for peers to get up-to-date stats
    const peerList = Array.from(this.peers.values());
    const enriched = await Promise.all(peerList.map(async (peer) => {
      try {
        const status = await this.fetchPeerStatus(peer.ip, peer.httpPort);
        return {
          ...peer,
          online: true,
          deviceName: status.deviceName || peer.deviceName,
          stats: status.stats || peer.stats
        };
      } catch (e) {
        return {
          ...peer,
          online: (Date.now() - peer.lastSeen < PEER_TIMEOUT_MS)
        };
      }
    }));
    return enriched;
  }

  async checkManualPeer(ip, port = DEFAULT_HTTP_PORT) {
    try {
      const status = await this.fetchPeerStatus(ip, port);
      if (status && status.app === 'congedesk') {
        const peer = {
          deviceId: status.deviceId || ('dev-' + ip),
          deviceName: status.deviceName || 'CongéDesk App',
          ip,
          httpPort: port,
          stats: status.stats || null,
          lastSeen: Date.now(),
          online: true
        };
        this.peers.set(peer.deviceId, peer);
        return { success: true, peer };
      }
      return { success: false, error: 'Appareil CongéDesk introuvable à cette adresse.' };
    } catch (err) {
      return { success: false, error: 'Impossible de joindre l\'appareil : ' + err.message };
    }
  }

  fetchPeerStatus(ip, port) {
    return new Promise((resolve, reject) => {
      const req = http.get(`http://${ip}:${port}/api/status`, { timeout: 2500 }, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.on('data', chunk => { body += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
      req.on('error', reject);
    });
  }

  fetchPeerExport(ip, port) {
    return new Promise((resolve, reject) => {
      const req = http.get(`http://${ip}:${port}/api/export`, { timeout: 10000 }, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.on('data', chunk => { body += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
      req.on('error', reject);
    });
  }

  postJson(ip, port, pathUrl, payload) {
    return new Promise((resolve, reject) => {
      const dataStr = JSON.stringify(payload);
      const req = http.request({
        hostname: ip,
        port,
        path: pathUrl,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(dataStr)
        },
        timeout: 10000
      }, (res) => {
        let body = '';
        res.on('data', chunk => { body += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            resolve({ raw: body });
          }
        });
      });
      req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
      req.on('error', reject);
      req.write(dataStr);
      req.end();
    });
  }

  // Two-way smart merge with peer
  async syncWithPeer(ip, port) {
    try {
      // 1. Fetch remote data
      const remoteData = await this.fetchPeerExport(ip, port);
      // 2. Merge remote data locally
      const localMergeResult = db.mergeDatabasePayload(remoteData);

      // 3. Send combined local data to remote
      const combinedLocal = db.exportDatabasePayload();
      const remoteMergeResult = await this.postJson(ip, port, '/api/sync', combinedLocal);

      return {
        success: true,
        localMerged: localMergeResult,
        remoteMerged: remoteMergeResult
      };
    } catch (err) {
      console.error('syncWithPeer error:', err);
      return { success: false, error: err.message };
    }
  }

  // Pull and replace local DB from peer
  async pullFromPeer(ip, port) {
    try {
      const remoteData = await this.fetchPeerExport(ip, port);
      const result = db.replaceDatabasePayload(remoteData);
      return { success: true, result };
    } catch (err) {
      console.error('pullFromPeer error:', err);
      return { success: false, error: err.message };
    }
  }

  // Push local DB to peer
  async pushToPeer(ip, port) {
    try {
      const localData = db.exportDatabasePayload();
      const result = await this.postJson(ip, port, '/api/replace', localData);
      return { success: true, result };
    } catch (err) {
      console.error('pushToPeer error:', err);
      return { success: false, error: err.message };
    }
  }

  async start() {
    await this.startHttpServer();
    this.startUdpDiscovery();
  }

  stop() {
    if (this.broadcastTimer) clearInterval(this.broadcastTimer);
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    if (this.udpSocket) {
      try { this.udpSocket.close(); } catch (e) {}
    }
    if (this.httpServer) {
      try { this.httpServer.close(); } catch (e) {}
    }
  }
}

const syncService = new SyncService();

module.exports = syncService;
