import React, { useState, useEffect, useRef } from 'react';
import { MESSAGE_TYPE } from '../../../constants/static';
import eventHub from '../../../manage/utils/EventHub';
import { scrollToBottom } from '../../../utils/util';
import ReferenceComponent from './ReferenceComponent';
import MarkdownRenderer from './MarkdownRenderer';
import LoadingSpinner from '../../../components/LoadingSpinner';
import logger from '../../../utils/logger';

export interface ChatMessage {
  record_id?: string;
  request_id?: string;
  content: string;
  is_from_self: boolean;
  timestamp: number;
  is_final?: boolean;
  is_loading?: boolean;
  loading_message?: boolean;
  from_avatar?: string;
  from_name?: string;
  status?: string;
  agent_thought?: any;
  references?: any[];
  tokens_msg?: any;
  option_cards?: Array<string | { text: string } | { label: string; value: string }>;
}

interface ClientChatProps {
  onSend: (question: string) => void;
  onMessageSelect?: (message: ChatMessage | null) => void;
  selectedMessage?: ChatMessage | null;
}

const deriveMessageKey = (message: ChatMessage, fallbackIndex?: number) => {
  if (!message) return '';
  return (
    message.record_id ||
    message.request_id ||
    (message.timestamp ? `${message.timestamp}-${message.is_from_self ? 'self' : 'bot'}` : `idx-${fallbackIndex || 0}`)
  );
};

const ClientChat: React.FC<ClientChatProps> = ({ onSend, onMessageSelect, selectedMessage }) => {
  const [msgList, setMsgList] = useState<ChatMessage[]>([]);
  const [jsScrolling, setJsScrolling] = useState(false);
  const [userScrolling, setUserScrolling] = useState(false);
  const componentId = useRef(`client-chat-${Date.now()}`);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const lastAutoSelectedRef = useRef<string | null>(null);
  const userSelectedRef = useRef(false);
  const selectedSnapshotRef = useRef<string | null>(null);
  const lastScrollTop = useRef<number>(0);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleResize = () => {
      // Height is now managed by CSS flexbox
    };

    window.addEventListener('resize', handleResize);

    const handleMsgContentChange = (res: any) => {
      const { chatsContent, type } = res;
      renderMsgList(chatsContent, type);
    };

    eventHub.registerComponent(componentId.current);
    eventHub.addComponentListener(componentId.current, 'client_msgContentChange', handleMsgContentChange);

    return () => {
      window.removeEventListener('resize', handleResize);
      eventHub.offComponentEvents(componentId.current);
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const chatContainer = chatContainerRef.current;
      if (!chatContainer) return;

      // Clear any existing timeout
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }

      const currentScrollTop = chatContainer.scrollTop;
      const scrollHeight = chatContainer.scrollHeight;
      const clientHeight = chatContainer.clientHeight;
      const distanceFromBottom = scrollHeight - (currentScrollTop + clientHeight);

      // If user scrolls up (and not at bottom), mark as user scrolling
      if (currentScrollTop < lastScrollTop.current && distanceFromBottom > 50) {
        if (!jsScrolling) {
          setUserScrolling(true);
        }
      }
      // If user scrolls to near bottom (within 50px), resume auto-scroll
      else if (distanceFromBottom < 50) {
        scrollTimeoutRef.current = setTimeout(() => {
          setUserScrolling(false);
        }, 100);
      }

      lastScrollTop.current = currentScrollTop;
      setJsScrolling(false);
    };

    const chatContainer = chatContainerRef.current;
    if (chatContainer) {
      chatContainer.addEventListener('scroll', handleScroll, { passive: true });
    }

    return () => {
      if (chatContainer) {
        chatContainer.removeEventListener('scroll', handleScroll);
      }
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [jsScrolling]);

  useEffect(() => {
    if (!onMessageSelect) return;

    if (msgList.length === 0) {
      lastAutoSelectedRef.current = null;
      selectedSnapshotRef.current = null;
      userSelectedRef.current = false;
      if (!userSelectedRef.current) {
        onMessageSelect(null);
      }
      return;
    }

    const latestDetail = selectLatestDetailMessage(msgList);
    if (!latestDetail) {
      return;
    }

    const { message: candidate, index: candidateIndex } = latestDetail;
    const candidateKey = deriveMessageKey(candidate, candidateIndex);
    const snapshot = buildSnapshot(candidate);
    const selectedKey = selectedMessage ? deriveMessageKey(selectedMessage) : null;
    const shouldAutoSelect = !userSelectedRef.current || !selectedMessage;

    if (shouldAutoSelect) {
      const keyChanged = lastAutoSelectedRef.current !== candidateKey;
      const snapshotChanged = selectedSnapshotRef.current !== snapshot || selectedKey !== candidateKey;

      if (keyChanged || snapshotChanged) {
        lastAutoSelectedRef.current = candidateKey;
        userSelectedRef.current = false;
        selectedSnapshotRef.current = snapshot;
        onMessageSelect(candidate);
      }
    }
  }, [msgList, onMessageSelect, selectedMessage]);

  useEffect(() => {
    if (!onMessageSelect || !selectedMessage) return;

    const selectedKey = deriveMessageKey(selectedMessage);
    if (!selectedKey) return;

    const foundIndex = msgList.findIndex((msg, index) => deriveMessageKey(msg, index) === selectedKey);
    if (foundIndex === -1) return;

    const latest = msgList[foundIndex];
    const snapshot = buildSnapshot(latest);
    if (selectedSnapshotRef.current === snapshot) {
      return;
    }

    selectedSnapshotRef.current = snapshot;
    onMessageSelect(latest);
  }, [msgList, selectedMessage, onMessageSelect]);

  const renderMsgList = (data: ChatMessage[] = [], type: string) => {
    const safeData = Array.isArray(data) ? data : [];
    logger.debug('ClientChat renderMsgList', { type, length: safeData.length });
    const noScrollEvt = [MESSAGE_TYPE.HISTORY, MESSAGE_TYPE.STOP, MESSAGE_TYPE.WORKBENCH_HISTORY, MESSAGE_TYPE.FEEDBACK];
    const list = safeData.map(el => ({ ...el, showPop: true }));
    
    setMsgList(list);

    setTimeout(() => {
      const chatContainer = chatContainerRef.current;
      if (!chatContainer) return;

      // Auto-scroll only if user is not manually scrolling
      if (!userScrolling && !noScrollEvt.includes(type)) {
        setJsScrolling(true);
        scrollToBottom(chatContainer, chatContainer.scrollHeight);
      }
      
      // Reset user scrolling when message is complete
      if (list.length > 0 && list[list.length - 1].is_final === true) {
        setUserScrolling(false);
      }
    }, 100);
  };

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(date);
  };

  const renderMessage = (item: ChatMessage, index: number) => {
    const showTimestamp = index === 0 ||
      (index !== 0 && item.timestamp &&
       (Number(item.timestamp) - Number(msgList[index - 1].timestamp)) > 2 * 60 * 1000);

    const messageKey = deriveMessageKey(item, index);
    const selectedKey = selectedMessage ? deriveMessageKey(selectedMessage) : null;
    const isSelected = selectedKey === messageKey;

    const botDisplayName = item.from_name || 'Chatbot';

    return (
      <div key={index} className={`message-container${isSelected ? ' message-selected' : ''}`}>
        {showTimestamp && (
          <div className="message-timestamp">
            {formatTimestamp(item.timestamp)}
          </div>
        )}
        
        {item.is_from_self ? (
          <div className="message-user">
            <div className="message-user-meta">
              <div className="message-label message-label-user">User</div>
              <div 
                className="message-user-content"
                onClick={() => {
                  const resolved = resolveDetailMessage(item, index, msgList);
                  const resolvedKey = deriveMessageKey(resolved.message, resolved.index);
                  const latest = selectLatestDetailMessage(msgList);
                  const latestKey = latest ? deriveMessageKey(latest.message, latest.index) : null;
                  lastAutoSelectedRef.current = resolvedKey;
                  userSelectedRef.current = latestKey === resolvedKey ? false : true;
                  selectedSnapshotRef.current = buildSnapshot(resolved.message);
                  onMessageSelect?.(resolved.message);
                }}
              >
                {/* User messages don't show loading state */}
                <MarkdownRenderer content={item.content} />
              </div>
            </div>
            <div className="message-user-avatar" aria-hidden>
              <i className="ri-user-3-fill"></i>
            </div>
          </div>
        ) : (
          <div className="message-bot">
            <img 
              className="message-bot-avatar" 
              src={item.from_avatar || 'https://qbot-1251316161.cos.ap-nanjing.myqcloud.com/avatar.png'} 
              alt="AI Assistant" 
            />
            <div 
              className="message-bot-content"
              onClick={() => {
                const resolved = resolveDetailMessage(item, index, msgList);
                const resolvedKey = deriveMessageKey(resolved.message, resolved.index);
                const latest = selectLatestDetailMessage(msgList);
                const latestKey = latest ? deriveMessageKey(latest.message, latest.index) : null;
                lastAutoSelectedRef.current = resolvedKey;
                userSelectedRef.current = latestKey === resolvedKey ? false : true;
                selectedSnapshotRef.current = buildSnapshot(resolved.message);
                onMessageSelect?.(resolved.message);
              }}
            >
              <div className="message-label message-label-bot">{botDisplayName}</div>
              {item.loading_message && (
                <div className="loading-message">
                  <LoadingSpinner size="25" speed="0.8" className="inline" />
                </div>
              )}

              {item.content && (
                <div className="message-bot-text">
                  <MarkdownRenderer content={item.content} />
                </div>
              )}

              {item.references && item.references.length > 0 && (
                <ReferenceComponent referencesList={item.references} />
              )}

              {Array.isArray(item.option_cards) && item.option_cards.length > 0 && (
                <div className="option-cards">
                  {item.option_cards.map((opt: any, i: number) => {
                    const label = typeof opt === 'string' ? opt : (opt.text || opt.label || opt.value || '');
                    if (!label) return null;
                    return (
                      <button
                        key={i}
                        className="option-card-btn"
                        onClick={() => onSend(label)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div 
      ref={chatContainerRef}
      className="chat-messages-container"
    >
      {msgList.map((item, index) => renderMessage(item, index))}
    </div>
  );
};

const buildSnapshot = (message: ChatMessage): string => {
  if (!message) return '';
  try {
    return JSON.stringify({
      content: message.content,
      loading_message: message.loading_message,
      status: message.status,
      is_final: message.is_final,
      timestamp: message.timestamp,
      request_id: message.request_id,
      record_id: message.record_id,
      agent_thought: message.agent_thought,
      tokens_msg: message.tokens_msg,
      references: message.references
    });
  } catch (error) {
    return [
      message.timestamp,
      message.request_id,
      message.record_id,
      message.content ? String(message.content).length : 0,
      message.agent_thought ? JSON.stringify(message.agent_thought).length : 0,
      message.tokens_msg ? JSON.stringify(message.tokens_msg).length : 0
    ].join('|');
  }
};

const resolveDetailMessage = (
  source: ChatMessage,
  fallbackIndex: number,
  list: ChatMessage[]
): { message: ChatMessage; index: number } => {
  if (!source || !Array.isArray(list) || list.length === 0) {
    return { message: source, index: fallbackIndex };
  }

  const fallbackKey = deriveMessageKey(source, fallbackIndex);
  const findByKey = (key: string) =>
    list.findIndex((msg, idx) => deriveMessageKey(msg, idx) === key);

  const requestId = source.request_id;
  const recordId = source.record_id;

  if (!source.is_from_self) {
    const idx = findByKey(fallbackKey);
    if (idx !== -1) {
      return { message: list[idx], index: idx };
    }
  }

  if (requestId || recordId) {
    const idx = list.findIndex((msg) => {
      if (msg.is_from_self) return false;
      if (recordId && msg.record_id === recordId) return true;
      if (requestId && msg.request_id === requestId) return true;
      return false;
    });
    if (idx !== -1) {
      return { message: list[idx], index: idx };
    }
  }

  const matchedIndex = findByKey(fallbackKey);
  if (matchedIndex !== -1) {
    return { message: list[matchedIndex], index: matchedIndex };
  }

  return { message: source, index: fallbackIndex };
};

const selectLatestDetailMessage = (list: ChatMessage[]): { message: ChatMessage; index: number } | null => {
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }

  const fallbackIndex = list.length - 1;
  const fallbackMessage = list[fallbackIndex];
  return resolveDetailMessage(fallbackMessage, fallbackIndex, list);
};

export default ClientChat;
