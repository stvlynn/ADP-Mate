import React, { useEffect, useState, useRef } from 'react';
import { ACCESS_TYPE } from '../../constants/static';
import clientData from './utils/ClientData';
import sseManager from '../../manage/sse';
import eventHub from '../../manage/utils/EventHub';
import CommonHeader from './components/CommonHeader';
import ClientChat, { ChatMessage } from './components/ClientChat';
import QuestionInput from './components/QuestionInput';
import MessageDetailsSidebar from './components/MessageDetailsSidebar';
import logger from '../../utils/logger';

const DEFAULT_META_TEXT = 'ADP Chat UI - Chat UI for Tencent Cloud ADP';

const ChatDemo: React.FC = () => {
  const componentId = useRef(`chat-demo-${Date.now()}`);

  const [title, setTitle] = useState<string>('Chatbot');
  const [subtitle, setSubtitle] = useState<string>('');
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isClosing, setIsClosing] = useState<boolean>(false);
  const hasWorkflowMetaRef = useRef(false);

  useEffect(() => {
    logger.debug('ChatDemo init connect type', ACCESS_TYPE);
    
    if (ACCESS_TYPE === 'ws') {
      clientData.init();
    } else {
      sseManager.init();
    }

    eventHub.registerComponent(componentId.current);

    // Initialize title/subtitle from workflow meta if available; fallback to cached config
    try {
      const wf = (window as any).$workflowMeta;
      if (wf && (wf.name || wf.desc)) {
        hasWorkflowMetaRef.current = true;
        if (wf.name) setTitle(wf.name);
        if (wf.desc) setSubtitle(wf.desc);
      } else {
        const cached = ACCESS_TYPE === 'ws' ? clientData.getConfigInfo?.() : sseManager.getConfigInfo?.();
        if (cached && (cached.name || cached.title)) {
          setTitle(cached.name || cached.title);
        }
      }
    } catch {}

    const handleConfigChange = (res: any) => {
      logger.debug('ChatDemo received config change');
      // Do not override workflow meta if present
      if (!hasWorkflowMetaRef.current && res && (res.name || res.title)) {
        setTitle(res.name || res.title);
      }
    };

    const handleMsgContentChange = (res: any) => {
      const { chatsContent, type } = res;
      logger.debug('ChatDemo received message content change', type, Array.isArray(chatsContent) ? chatsContent.length : 0);
      // Keep app header stable when workflow meta is present; avoid switching to latest bot name
      if (!hasWorkflowMetaRef.current && Array.isArray(chatsContent)) {
        // Find last bot message that has from_name
        for (let i = chatsContent.length - 1; i >= 0; i--) {
          const m = chatsContent[i];
          if (!m?.is_from_self && (m?.from_name || m?.bot_name)) {
            setTitle(m.from_name || m.bot_name);
            break;
          }
        }
      }
    };

    eventHub.addComponentListener(componentId.current, 'client_configChange', handleConfigChange);
    eventHub.addComponentListener(componentId.current, 'client_msgContentChange', handleMsgContentChange);

    return () => {
      eventHub.offComponentEvents(componentId.current);
      if (ACCESS_TYPE === 'ws') {
        clientData.destroy();
      } else {
        sseManager.destroy();
      }
    };
  }, []);

  useEffect(() => {
    const pageTitle = title && title.trim().length > 0 ? title.trim() : DEFAULT_META_TEXT;
    document.title = pageTitle;

    const descriptionContent = subtitle && subtitle.trim().length > 0 ? subtitle.trim() : DEFAULT_META_TEXT;
    let descriptionTag = document.querySelector('meta[name="description"]');
    if (!descriptionTag) {
      descriptionTag = document.createElement('meta');
      descriptionTag.setAttribute('name', 'description');
      document.head.appendChild(descriptionTag);
    }
    descriptionTag.setAttribute('content', descriptionContent);
  }, [title, subtitle]);

  const handleSendQuestion = (question: string) => {
    logger.debug('ChatDemo onSendQuestion triggered');
    
    if (ACCESS_TYPE === 'ws') {
      clientData.triggerSendMsg(question);
    } else {
      sseManager.sseSendMsg(question);
    }
  };

  const toggleSidebar = () => {
    if (isSidebarOpen) {
      // Start closing animation
      setIsClosing(true);
      // Immediately update sidebar state for input area transition
      setIsSidebarOpen(false);
      // Wait for animation to complete before clearing closing state
      setTimeout(() => {
        setIsClosing(false);
      }, 300); // Match animation duration
    } else {
      // Open immediately
      setIsSidebarOpen(true);
    }
  };

  return (
    <div className="chat-container-new">
      {/* Header */}
      <CommonHeader 
        title={title} 
        subtitle={subtitle}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={toggleSidebar}
      />
      
      {/* Main Content Area with Sidebar */}
      <div className="chat-main-content">
        {/* Left: Chat Area with Input */}
        <div className={`chat-left-panel ${isSidebarOpen ? 'with-sidebar' : 'without-sidebar'}`}>
          {/* Chat Messages Area */}
          <div className="chat-messages-area">
            <ClientChat 
              onSend={handleSendQuestion} 
              onMessageSelect={setSelectedMessage}
              selectedMessage={selectedMessage}
            />
          </div>
        </div>
        
        {/* Right: Message Details Sidebar */}
        {(isSidebarOpen || isClosing) && (
          <MessageDetailsSidebar 
            selectedMessage={selectedMessage}
            className={isClosing ? 'sidebar-closing' : ''}
          />
        )}
      </div>
      
      {/* Input Area - Fixed at bottom, spans full width minus sidebar */}
      <div className={`chat-input-area-fixed ${isSidebarOpen ? 'with-sidebar' : 'without-sidebar'}`}>
        <QuestionInput onSend={handleSendQuestion} />
      </div>
    </div>
  );
};

export default ChatDemo;
