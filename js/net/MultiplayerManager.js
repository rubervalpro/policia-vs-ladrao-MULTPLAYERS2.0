export class MultiplayerManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest' | null
    this.roomCode = null;
    this.handlers = {};
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  emit(event, payload) {
    if (this.handlers[event]) {
      this.handlers[event](payload);
    }
  }

  generateRoomCode() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return `PL-${num}`;
  }

  disconnect() {
    if (this.conn) {
      try {
        this.conn.close();
      } catch (_) {}
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (_) {}
      this.peer = null;
    }
    this.role = null;
    this.roomCode = null;
  }

  createRoom(hostCharacterId) {
    this.disconnect();
    this.role = 'host';
    this.roomCode = this.generateRoomCode();

    const peerId = `policia-ladrao-${this.roomCode}`;
    this.peer = new window.Peer(peerId);

    this.peer.on('open', () => {
      this.emit('roomReady', { code: this.roomCode });
    });

    this.peer.on('connection', (conn) => {
      if (this.conn) {
        conn.close();
        return;
      }
      this.conn = conn;
      this.setupConnection(conn, hostCharacterId);
    });

    this.peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        // Código colidiu por acaso, gera outro automaticamente
        this.createRoom(hostCharacterId);
        return;
      }
      this.emit('error', `Erro na sala: ${err.message || err.type}`);
    });
  }

  joinRoom(rawCode, guestCharacterId) {
    const clean = (rawCode || '').trim().toUpperCase();
    if (!clean) {
      this.emit('error', 'Digite o código da sala do seu amigo.');
      return;
    }

    const formatted = clean.startsWith('PL-') ? clean : `PL-${clean}`;
    this.disconnect();
    this.role = 'guest';
    this.roomCode = formatted;

    this.peer = new window.Peer();

    this.peer.on('open', () => {
      const targetPeerId = `policia-ladrao-${formatted}`;
      const conn = this.peer.connect(targetPeerId, { reliable: true });
      this.conn = conn;
      this.setupConnection(conn, guestCharacterId);
    });

    this.peer.on('error', (err) => {
      if (err.type === 'peer-unavailable') {
        this.emit('error', 'Sala não encontrada. Confira o código com seu amigo.');
      } else {
        this.emit('error', `Não foi possível conectar: ${err.message || err.type}`);
      }
    });
  }

  setupConnection(conn, localCharacterId) {
    conn.on('open', () => {
      this.send({ type: 'hello', characterId: localCharacterId });
      this.emit('connected', { role: this.role });
    });

    conn.on('data', (data) => {
      if (!data || typeof data !== 'object') return;
      this.emit('message', data);
    });

    conn.on('close', () => {
      this.emit('disconnected');
    });

    conn.on('error', () => {
      this.emit('error', 'Conexão perdida com o outro jogador.');
    });
  }

  send(data) {
    if (this.conn && this.conn.open) {
      this.conn.send(data);
    }
  }

  isConnected() {
    return !!(this.conn && this.conn.open);
  }
}