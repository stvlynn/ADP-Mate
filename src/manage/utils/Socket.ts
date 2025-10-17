import io, { Socket } from 'socket.io-client';
import eventHub from './EventHub';
import logger from '../../utils/logger';
import { ACCESS_TYPE } from '../../constants/static';
import { getRuntimeEnv } from '../runtimeEnv';

function safeEmit(event: string, ...args: any[]) {
  try {
    eventHub.emit(event, ...args);
  } catch (error) {
    logger.error(`Error emitting event '${event}':`, error);
  }
}

const path = '/v1/qbot/chat/conn/';
let initSocket = 1;

const resolveWsOrigin = () => {
  const runtimeEnv = getRuntimeEnv();
  if (runtimeEnv.WS_BASE_URL) {
    return runtimeEnv.WS_BASE_URL || '';
  }
  return process.env.WS_BASE_URL || '';
};

class SocketManager {
  private socket: Socket | null = null;
  private connected = false;
  private listenerRegistry: Map<string, Map<(data: any) => void, (data: any) => void>> = new Map();
  private tokenPollTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingEmits: Array<{ eventName: string; payload: any }> = [];
  private destroyed = false;
  private enabled: boolean;

  constructor(enabled: boolean) {
    this.enabled = enabled;
    if (this.enabled) {
      this.waitForTokensAndConnect();
    } else {
      logger.debug('SocketManager disabled (non-WS mode)');
    }
  }

  private waitForTokensAndConnect() {
    if (!this.enabled) return;
    const checkTokens = () => {
      if (this.destroyed) return;
      const tokenArr = (window as any).webimToken || [];
      const mainToken = tokenArr.filter((item: any) => {
        return item.type !== 4;
      })[0]?.token;

      if (mainToken) {
        this.clearTokenPollTimer();
        logger.debug('SocketManager tokens available, initializing connection');
        this.initializeSocket();
      } else {
        logger.debug('SocketManager waiting for tokens');
        this.tokenPollTimer = setTimeout(checkTokens, 100);
      }
    };

    checkTokens();
  }

  private clearTokenPollTimer() {
    if (this.tokenPollTimer) {
      clearTimeout(this.tokenPollTimer);
      this.tokenPollTimer = null;
    }
  }

  private initializeSocket() {
    if (!this.enabled) return;
    if (this.destroyed) return;
    if (this.socket) {
      return;
    }

    const tokenArr = (window as any).webimToken || [];
    const mainToken = tokenArr.filter((item: any) => {
      return item.type !== 4;
    })[0]?.token;

    logger.debug('SocketManager initializing connection', { hasToken: Boolean(mainToken) });

    const origin = resolveWsOrigin();

    this.socket = io(origin, {
      path: path,
      transports: ['websocket', 'polling'],
      withCredentials: true,
      auth: async (cb) => {
        try {
          const currentTokenArr = (window as any).webimToken || [];
          const currentMainToken = currentTokenArr.filter((item: any) => {
            return item.type !== 4;
          })[0]?.token;

          logger.debug('SocketManager auth callback invoked', { hasToken: Boolean(currentMainToken) });

          if (initSocket === 1) {
            const token = currentMainToken || '';
            cb({ token: token });
            initSocket++;
          } else {
            const token = currentMainToken || '';
            cb({ token: token });
            initSocket++;
          }
        } catch (e) {
          logger.error('SocketManager auth error', e);
          cb({ token: '' });
        }
      }
    });

    this.setupEventListeners();
    this.attachRegisteredListeners();
  }

  private setupEventListeners() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      logger.info('SocketManager connected');
      this.connected = true;
      safeEmit('connect');
      this.flushPendingEmits();
    });

    this.socket.on('connect_error', (error) => {
      logger.warn('SocketManager connection error', error);
      safeEmit('connectError');
      this.socket?.connect();
    });

    this.socket.on('error', (error) => {
      logger.error('SocketManager error', error);
      if (error && error.error) {
        logger.error('SocketManager server error message', error.error.message || error.error);
      }
      if (error && error.payload && error.payload.error) {
        logger.error('SocketManager payload error message', error.payload.error.message || '服务出错了！');
      }
      try {
        safeEmit('error', error);
      } catch (e) {
        logger.error('SocketManager safeEmit error', e);
      }
    });

    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      try {
        safeEmit('disconnect', reason);
      } catch (e) {
        logger.error('SocketManager safeEmit disconnect error', e);
      }
    });

    this.socket.io.on('error', (error) => {
      try {
        safeEmit('SocketError', error);
      } catch (e) {
        logger.error('SocketManager safeEmit SocketError error', e);
      }
    });

    this.socket.io.on('reconnect', (attemptNumber) => {
      try {
        safeEmit('reconnect', `Reconnected to server after ${attemptNumber} attempts`);
      } catch (e) {
        logger.error('SocketManager safeEmit reconnect error', e);
      }
    });

    this.socket.io.on('reconnect_attempt', (attemptNumber) => {
      try {
        safeEmit('reconnectAttempt', `Attempt number ${attemptNumber} to reconnect to server`);
      } catch (e) {
        logger.error('SocketManager safeEmit reconnectAttempt error', e);
      }
    });

    this.socket.io.on('reconnect_error', (error) => {
      try {
        safeEmit('reconnectError', error);
      } catch (e) {
        logger.error('SocketManager safeEmit reconnectError error', e);
      }
    });

    this.socket.io.on('reconnect_failed', () => {
      safeEmit('reconnectFailed');
    });
  }

  emit(eventName: string, params: any) {
    if (!this.enabled) {
      logger.debug('SocketManager emit skipped (disabled)', { eventName });
      return;
    }
    logger.debug('SocketManager emit requested', { eventName, connected: this.connected });
    
    if (this.socket && this.connected) {
      this.sendThroughSocket(eventName, params);
    } else {
      logger.debug('SocketManager queueing emit until connected', { eventName });
      this.pendingEmits.push({ eventName, payload: params });
    }
  }

  on(eventName: string, cb: (data: any) => void) {
    if (!this.enabled) {
      logger.debug('SocketManager on skipped (disabled)', { eventName });
      return () => undefined;
    }
    if (!this.listenerRegistry.has(eventName)) {
      this.listenerRegistry.set(eventName, new Map());
    }

    const eventMap = this.listenerRegistry.get(eventName)!;
    if (eventMap.has(cb)) {
      return () => this.off(eventName, cb);
    }

    const dataCB = (data: any) => {
      logger.debug('SocketManager received event payload', { eventName });
      const normalized = (data && Object.prototype.hasOwnProperty.call(data, 'payload')) ? data.payload : data;
      cb(normalized);
    };

    eventMap.set(cb, dataCB);

    if (this.socket) {
      this.socket.on(eventName, dataCB);
      logger.debug('SocketManager listener attached immediately', { eventName });
    } else {
      logger.debug('SocketManager listener recorded for later attach', { eventName });
    }

    return () => this.off(eventName, cb);
  }

  off(eventName: string, cb?: (data: any) => void) {
    if (!this.enabled) return;
    const eventMap = this.listenerRegistry.get(eventName);
    if (!eventMap) return;

    const remove = (original: (data: any) => void) => {
      const wrapped = eventMap.get(original);
      if (!wrapped) return;
      if (this.socket) {
        this.socket.off(eventName, wrapped);
      }
      eventMap.delete(original);
    };

    if (cb) {
      remove(cb);
    } else {
      Array.from(eventMap.keys()).forEach(remove);
    }

    if (eventMap.size === 0) {
      this.listenerRegistry.delete(eventName);
    }
  }

  isConnected() {
    return this.connected;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.connected = false;
    }
  }

  destroy() {
    if (!this.enabled) {
      this.destroyed = true;
      return;
    }
    this.destroyed = true;
    this.clearTokenPollTimer();
    this.pendingEmits = [];

    if (this.socket) {
      this.listenerRegistry.forEach((eventMap, eventName) => {
        eventMap.forEach((wrapped) => {
          this.socket!.off(eventName, wrapped);
        });
      });
      this.socket.removeAllListeners();
      this.socket.disconnect();
    }

    this.listenerRegistry.clear();
    this.socket = null;
    this.connected = false;
  }

  private attachRegisteredListeners() {
    if (!this.socket) return;
    this.listenerRegistry.forEach((eventMap, eventName) => {
      eventMap.forEach((handler) => {
        this.socket!.on(eventName, handler);
        logger.debug('SocketManager attached registered listener', { eventName });
      });
    });
  }

  private sendThroughSocket(eventName: string, params: any) {
    if (!this.socket) return;
    const data = {
      payload: params
    };
    logger.debug('SocketManager emitting event', { eventName });
    this.socket.emit(eventName, data);
    logger.debug('SocketManager emit dispatched', { eventName });
  }

  private flushPendingEmits() {
    if (!this.socket || !this.connected || this.pendingEmits.length === 0) {
      return;
    }

    const queued = [...this.pendingEmits];
    this.pendingEmits = [];
    queued.forEach(({ eventName, payload }) => {
      this.sendThroughSocket(eventName, payload);
    });
  }
}

export const socketManager = new SocketManager(ACCESS_TYPE === 'ws');
export default socketManager;
