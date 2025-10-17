import { fetchEventSource } from '@microsoft/fetch-event-source';
import { v4 as uuidv4 } from 'uuid';
import eventHub from './utils/EventHub';
import { MESSAGE_TYPE, APP_KEY } from '../constants/static';
import { arrayUnique } from '../utils/util';
import logger from '../utils/logger';
import { getRuntimeEnv } from './runtimeEnv';

function safeEmit(event: string, ...args: any[]) {
  try {
    eventHub.emit(event, ...args);
  } catch (error) {
    logger.error(`Error emitting event '${event}':`, error);
  }
}

const path = '/v1/qbot/chat/sse';
const DEFAULT_SSE_ORIGIN = 'https://wss.lke.cloud.tencent.com';

const resolveSseOrigin = () => {
  const runtimeEnv = getRuntimeEnv();
  if (runtimeEnv.SSE_BASE_URL) {
    return runtimeEnv.SSE_BASE_URL || DEFAULT_SSE_ORIGIN;
  }
  return process.env.SSE_BASE_URL || DEFAULT_SSE_ORIGIN;
};

interface Cache {
  session_id: string;
  configInfo: any;
  chatsContent: any[];
  systemEvents: any[];
  transferInfo: {
    transferStatus: boolean;
    transferAvatar: string;
  };
}

class SSEManager {
  private cache: Cache = {
    session_id: '',
    configInfo: null,
    chatsContent: [],
    systemEvents: [],
    transferInfo: {
      transferStatus: false,
      transferAvatar: ''
    }
  };
  private timeoutTasks: { [key: string]: NodeJS.Timeout } = {};
  private msgSendTimeout = 2 * 60 * 1000;
  private sseController: AbortController | null = null;
  private initializationStarted = false;

  init() {
    if (this.initializationStarted) {
      return;
    }
    this.initializationStarted = true;
    this.queryConfigInfo();
  }

  // Try to read initial bot config from various sources (window/localStorage)
  private readInitialBotInfo(): any | null {
    try {
      const w: any = window as any;
      const fromWindow = w.qbotConfig || w.__QBOT_INIT__ || null;
      if (fromWindow) {
        logger.debug('SSE initial bot config found in window');
        return fromWindow;
      }
      const fromStorageRaw = localStorage.getItem('qbot_config');
      if (fromStorageRaw) {
        const parsed = JSON.parse(fromStorageRaw);
        logger.debug('SSE initial bot config found in localStorage');
        return parsed;
      }
    } catch (e) {
      logger.warn('SSE failed to read initial bot config', e);
    }
    return null;
  }

  // Normalize possible backend payload shapes into the UI's expected config
  private normalizeBotInfo(input: any): any | null {
    if (!input) return null;
    // Some backends wrap data under data or payload
    const src = input.data || input.payload || input;
    if (!src || typeof src !== 'object') return null;

    // Accept multiple key variants
    const name = src.name || src.bot_name || src.title || '';
    const avatar = src.avatar || src.avatar_url || src.icon || '';
    const is_available =
      typeof src.is_available === 'boolean' ? src.is_available : (src.enable ?? true);
    const bot_biz_id = src.bot_biz_id || src.biz_id || src.app_id || src.botId || '';
    const extra = src.extra || {};

    const normalized: any = {
      name,
      avatar,
      is_available,
      bot_biz_id,
      ...extra
    };

    return normalized;
  }

  async queryConfigInfo() {
    try {
      const sessionId = uuidv4();
      this.cache.session_id = sessionId;

      // Defaults (fallback)
      const defaultInfo = {
        name: '测试机器人',
        avatar: 'https://qbot-1251316161.cos.ap-nanjing.myqcloud.com/avatar.png',
        is_available: true,
        bot_biz_id: '1664519736704069632'
      };

      // Try dynamic sources first
      const initial = this.readInitialBotInfo();
      const normalized = this.normalizeBotInfo(initial) || defaultInfo;

      this.cache.configInfo = { ...normalized, session_id: sessionId };
      try {
        localStorage.setItem('qbot_config', JSON.stringify(this.cache.configInfo));
      } catch {}
      logger.debug('SSE initialized config info');
      safeEmit('client_configChange', this.cache.configInfo);
    } catch (e) {
      logger.error('获取会话信息失败，请刷新页面重试！');
    }
  }

  getConfigInfo() {
    return this.cache.configInfo;
  }

  getChatsContent() {
    return this.cache.chatsContent || [];
  }

  getMsgById(msgId: string) {
    return this.cache.chatsContent.find((r) => r.record_id === msgId);
  }

  async getQASse(data: string, requestId: string) {
    const params = {
      request_id: requestId,
      content: data,
      bot_app_key: APP_KEY,
      visitor_biz_id: '1',
      session_id: this.cache.session_id,
      visitor_labels: []
    };

    this.sseController = new AbortController();

    try {
      const sseUrl = `${resolveSseOrigin()}${path}`;

      await fetchEventSource(sseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(params),
        openWhenHidden: true,
        signal: this.sseController.signal,
        onopen: async (response) => {
          logger.debug('SSE connection opened');
        },
        onmessage: (rsp) => {
          logger.debug('SSE message received');
          const event = JSON.parse(rsp.data);
          
          // Some servers may push config/meta events early in the stream
          if (event && (event.type === 'config' || event.type === 'init' || event.type === 'session' || event.type === 'bot_info')) {
            try {
              const maybe = event.payload || event.data || event;
              const normalized = this.normalizeBotInfo(maybe);
              if (normalized) {
                this.cache.configInfo = {
                  ...this.cache.configInfo,
                  ...normalized,
                  session_id: this.cache.session_id
                };
                try {
                  localStorage.setItem('qbot_config', JSON.stringify(this.cache.configInfo));
                } catch {}
                logger.debug('SSE config updated from stream');
                safeEmit('client_configChange', this.cache.configInfo);
              } else {
                logger.debug('SSE config-like event could not be normalized');
              }
            } catch (err) {
              logger.warn('SSE failed to apply config from stream event', err);
            }
          }

          if (event.type === 'reply') {
            let data = event.payload;
            if (data.session_id !== this.cache.session_id) return;
            
            const findedMsg = this.getMsgById(data.record_id);
            if (findedMsg && findedMsg.is_final) return;
            
            this.assembleMsgContent(data, MESSAGE_TYPE.ANSWER);
            return;
          }

          if (event.type === 'token_stat') {
            this.handleTokenStat(event.payload);
            return;
          }

          if (event.type === 'thought') {
            this.handleThought(event.payload);
            return;
          }

          if (event.type === 'reference') {
            this.handleReference(event.payload);
            return;
          }

          if (event.type === 'error') {
            let rep = event.payload || event;
            if (rep && rep.error) {
              logger.error(rep.error.message || '服务出错了！');
            } else {
              logger.error('服务出错了！');
            }
          }
        },
        onerror: (error) => {
          logger.error('SSE error', error);
        }
      });
    } catch (error) {
      logger.error('SSE failed to connect', error);
    }
  }

  async sseSendMsg(msg: string) {
    if (!this.cache.configInfo || !this.cache.configInfo.session_id) {
      await this.queryConfigInfo();
    }

    const requestId = uuidv4();
    logger.debug('SSE send message invoked', { requestId });

    const msgContent = {
      request_id: requestId,
      content: msg,
      is_from_self: true,
      timestamp: +new Date(),
      is_final: true,
      is_loading: true
    };

    this.assembleMsgContent(msgContent, MESSAGE_TYPE.QUESTION);

    this.timeoutTasks[msgContent.request_id] = setTimeout(() => {
      this.assembleMsgContent({
        ...msgContent,
        failed: true
      }, MESSAGE_TYPE.ANSWER);
    }, this.msgSendTimeout);

    this.getQASse(msg, requestId);
  }

  private handleReference(data: any) {
    if (!data || data.session_id !== this.cache.session_id) return;
    const findedMsg = this.getMsgById(data.record_id);

    if (findedMsg) {
      findedMsg.references = Array.isArray(data.references)
        ? data.references.filter((reference: any) => reference.type !== 1)
        : [];
      safeEmit('client_msgContentChange', {
        chatsContent: this.cache.chatsContent,
        type: MESSAGE_TYPE.ANSWER
      });
    }
  }

  private handleTokenStat(data: any) {
    try {
      logger.debug('SSE token_stat received', { recordId: data?.record_id });
    } catch {}

    safeEmit('token_state_change', data);

    if (!data || data.session_id !== this.cache.session_id) return;

    let loadingMsg = this.cache.chatsContent.find((el) => el.loading_message);
    let loadingText = '思考中';

    if (loadingMsg) {
      if (data.procedures && data.procedures.length > 0) {
        loadingText = data.procedures[data.procedures.length - 1].title || '思考中';
      }

      let currentList = this.cache.chatsContent;
      currentList.forEach((el: any) => {
        if (el.loading_message) {
          el.text = loadingText;
          el.record_id = data.record_id;
          el.tokens_msg = data;

          if ((window as any).webimToken && (window as any).webimToken[0].pattern === 'standard') {
            el.is_final = false;
          }
        }
      });

      safeEmit('client_msgContentChange', {
        chatsContent: this.cache.chatsContent,
        type: MESSAGE_TYPE.ANSWER
      });
      return;
    }

    let findedMsg = this.cache.chatsContent.find(
      (el) => el.record_id === data.record_id
    );

    if (!findedMsg) return;
    findedMsg.tokens_msg = data;

    safeEmit('client_msgContentChange', {
      chatsContent: this.cache.chatsContent,
      type: MESSAGE_TYPE.ANSWER
    });
  }

  private handleThought(data: any) {
    if (!data || data.session_id !== this.cache.session_id) return;

    let findedMsg = this.cache.chatsContent.find(
      (el) => el.record_id === data.record_id
    );

    if (!findedMsg) return;

    if (data && data.procedures && data.procedures.length > 0) {
      data.procedures.forEach((el: any) => {
        el.show_type = this.getShowType(el);

        if (this.getShowType(el) === 'search-reference') {
          let quote_infos = el.debugging && el.debugging.quote_infos;
          let references = el.debugging && el.debugging.references &&
            el.debugging.references.map((m: any) => ({ ...m, id: m.index }));
          el.debugging.references = references || [];

          let content = el.debugging && el.debugging.display_content;

          if (quote_infos && quote_infos.length > 0) {
            el.display_content = this.handleTagInsertion(quote_infos, references, content);
          } else {
            el.display_content = content || '';
          }
        } else {
          let content = el.debugging && el.debugging.display_content;
          el.display_content = content || '';
        }
      });
    }

    findedMsg.agent_thought = data;

    safeEmit('client_msgContentChange', {
      chatsContent: this.cache.chatsContent,
      type: MESSAGE_TYPE.ANSWER
    });
  }

  private getShowType(item: any) {
    if (item.name === 'thought') {
      return 'md';
    } else if (item.status === 'success') {
      if (item.debugging && item.debugging.display_type === 1) {
        return 'search-reference';
      } else if (item.debugging && item.debugging.display_type === 2) {
        return 'knowledge-reference';
      } else {
        return 'json';
      }
    } else {
      return 'json';
    }
  }

  private handleTagInsertion(quote_infos: any[], references: any[], content: string) {
    let res = '';

    if (quote_infos && quote_infos.length > 0) {
      const quoteMock = quote_infos.reduce((acc: any[], curr: any) => {
        const existingItem = acc.find(item => item.position === curr.position);
        let matched = {};

        if (references && references.length > 0) {
          matched = references.find((i: any) => i.id === curr.index.toString()) || {};
        }

        if (existingItem) {
          existingItem.tag.push({ ...matched, id: curr.index });
        } else {
          acc.push({
            tag: [{ ...matched, id: curr.index }],
            position: curr.position
          });
        }
        return acc;
      }, []);

      let sortQuote = quoteMock.sort((a, b) => b.position - a.position);

      sortQuote.forEach((item: any) => {
        const tagIds = item.tag.map((tag: any) => tag.id);
        const tagString = `[${tagIds.join(',')}](@ref)`;
        res = content.slice(0, item.position) + tagString + content.slice(item.position);
        content = res;
      });

      return content;
    } else {
      return content;
    }
  }

  assembleMsgContent(msgList: any, type: string) {
    let newMsg = msgList;

    if (type === MESSAGE_TYPE.QUESTION) {
      this.cache.chatsContent.push(newMsg);
    } else if (type === MESSAGE_TYPE.ANSWER) {
      if (this.cache.chatsContent.length < 1) {
        this.cache.chatsContent.push(newMsg);
      } else {
        let currentList = this.cache.chatsContent;

        if (this.timeoutTasks[newMsg.request_id]) {
          clearTimeout(this.timeoutTasks[newMsg.request_id]);
        }

        for (let i = currentList.length - 1; i >= 0; i--) {
          const { transfer, quit, transferRobot } = currentList[i];
          const tmp = {
            ...newMsg,
            transfer,
            quit,
            transferRobot
          };

          if (currentList[i].tokens_msg) {
            tmp.tokens_msg = currentList[i].tokens_msg;
          }

          if (currentList[i].agent_thought) {
            tmp.agent_thought = currentList[i].agent_thought;
          }

          if (currentList[i].references) {
            tmp.references = currentList[i].references;
          }

          if (newMsg.record_id === currentList[i].record_id) {
            currentList[i] = tmp;
            break;
          }

          if (newMsg.request_id && newMsg.request_id === currentList[i].request_id && newMsg.is_from_self) {
            newMsg.is_loading = false;
            currentList[i] = tmp;
            
            if (!newMsg.is_evil && !this.cache.transferInfo.transferStatus) {
              currentList.push({
                loading_message: true,
                is_from_self: false,
                content: '',
                from_avatar: this.cache.configInfo.avatar,
                timestamp: Number(currentList[i].timestamp)
              });
            }
            break;
          }

          if (Number(newMsg.timestamp) >= Number(currentList[i].timestamp)) {
            if (currentList[i].loading_message) {
              currentList[currentList.length - 1] = newMsg;
            } else {
              currentList.splice(i + 1, 0, newMsg);
            }
            break;
          }

          if (i === 0 && Number(newMsg.timestamp) < Number(currentList[i].timestamp)) {
            currentList.splice(0, 0, newMsg);
          }
        }
      }
    } else if (type === MESSAGE_TYPE.HISTORY) {
      let currentList = this.cache.chatsContent;
      msgList = msgList.map((r: any) => ({
        ...r,
        is_history: true,
        is_final: true
      }));

      if (currentList.length === 0) {
        this.cache.chatsContent = [].concat(msgList);
      } else {
        let oldMsgCurrent = currentList[0];
        let newMsgHistory = msgList[msgList.length - 1];

        if (Number(newMsgHistory.timestamp) < Number(oldMsgCurrent.timestamp)) {
          this.cache.chatsContent = [...msgList, ...this.cache.chatsContent];
        } else {
          msgList.reverse().forEach((msg: any) => {
            for (let i = 0; i < this.cache.chatsContent.length; i++) {
              if (msg.record_id === this.cache.chatsContent[i].record_id) {
                this.cache.chatsContent[i] = msg;
                break;
              } else if (Number(msg.timestamp) <= Number(this.cache.chatsContent[i].timestamp)) {
                this.cache.chatsContent.splice(i, 0, msg);
                break;
              } else if (i === this.cache.chatsContent.length - 1 && Number(msg.timestamp) > Number(this.cache.chatsContent[i].timestamp)) {
                this.cache.chatsContent.splice(i + 1, 0, msg);
              }
            }
          });
        }
      }
    }

    this.cache.chatsContent = arrayUnique(this.cache.chatsContent, 'record_id', 'timestamp');

    safeEmit('client_msgContentChange', {
      chatsContent: this.cache.chatsContent,
      type
    });
  }

  stopGeneration() {
    const ongoingMsg = this.cache.chatsContent.find((r) => r.is_final === false);
    if (!ongoingMsg) return;

    if (this.sseController) {
      this.sseController.abort();
    }

    const findedMsg = this.getMsgById(ongoingMsg.record_id);
    if (findedMsg) {
      findedMsg.is_final = true;
      findedMsg.content = findedMsg.content.concat(`<span class="stop-ws">| 已停止生成</span>`);
      
      safeEmit('client_msgContentChange', {
        chatsContent: this.cache.chatsContent,
        type: MESSAGE_TYPE.STOP
      });
    }
  }

  destroy() {
    if (!this.initializationStarted) {
      return;
    }
    this.initializationStarted = false;
    Object.keys(this.timeoutTasks).forEach(key => {
      clearTimeout(this.timeoutTasks[key]);
    });
    if (this.sseController) {
      this.sseController.abort();
      this.sseController = null;
    }
  }
}

export const sseManager = new SSEManager();
export default sseManager;
