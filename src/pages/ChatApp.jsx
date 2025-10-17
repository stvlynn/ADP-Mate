import React, { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ACCESS_TYPE } from '../constants/static'
import { db } from '../lib/supabase'
import clientData from './chat-demo/utils/ClientData'
import sseManager from '../manage/sse'
import eventHub from '../manage/utils/EventHub'
import { setRuntimeEnv, clearRuntimeEnv } from '../manage/runtimeEnv'
import CommonHeader from './chat-demo/components/CommonHeader'
import ClientChat from './chat-demo/components/ClientChat'
import QuestionInput from './chat-demo/components/QuestionInput'
import MessageDetailsSidebar from './chat-demo/components/MessageDetailsSidebar'
import LoadingSpinner from '../components/LoadingSpinner'
import logger from '../utils/logger'

const DEFAULT_META_TEXT = 'ADP Chat UI - Chat UI for Tencent Cloud ADP'

const ChatApp = () => {
  const { slug } = useParams()
  const navigate = useNavigate()
  const componentId = useRef(`chat-app-${Date.now()}`)

  const [app, setApp] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('Chatbot')
  const [subtitle, setSubtitle] = useState('')
  const [selectedMessage, setSelectedMessage] = useState(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const [isClosing, setIsClosing] = useState(false)
  const [chatInitialized, setChatInitialized] = useState(false)
  
  const hasWorkflowMetaRef = useRef(false)

  // Load app configuration by slug
  useEffect(() => {
    loadAppConfig()
  }, [slug])

  // Initialize chat system when app config is loaded
  useEffect(() => {
    if (app && !chatInitialized) {
      initializeChatSystem()
    }
  }, [app, chatInitialized])

  const loadAppConfig = async () => {
    try {
      setLoading(true)
      setError('')
      
      const { data, error } = await db.getAppBySlug(slug)
      
      if (error || !data) {
        setError('应用不存在或已被禁用')
        return
      }

      if (!data.is_active) {
        setError('应用已被禁用')
        return
      }

      setApp(data)
      setTitle(data.name || 'Chatbot')
      setSubtitle(data.description || '')
      
      // Set up environment variables for this app
      setupAppEnvironment(data)
      
    } catch (error) {
      setError('加载应用配置失败')
      console.error('Error loading app config:', error)
    } finally {
      setLoading(false)
    }
  }

  const setupAppEnvironment = (appData) => {
    setRuntimeEnv({
      TENCENT_SECRET_ID: appData.tencent_secret_id || '',
      TENCENT_SECRET_KEY: appData.tencent_secret_key || '',
      TENCENT_APP_ID: appData.tencent_app_id || process.env.TENCENT_APP_ID,
      ACCESS_TYPE: appData.access_type || process.env.REACT_APP_ACCESS_TYPE,
      WS_BASE_URL: appData.ws_base_url || process.env.WS_BASE_URL,
      SSE_BASE_URL: appData.sse_base_url || process.env.SSE_BASE_URL
    })
  }

  const initializeChatSystem = async () => {
    try {
      logger.debug('ChatApp init connect type', app.access_type)
      
      // Initialize token for this specific app
      await initializeAppToken()
      
      if (app.access_type === 'ws') {
        clientData.init()
      } else {
        sseManager.init()
      }

      eventHub.registerComponent(componentId.current)

      // Set up event listeners
      const handleConfigChange = (res) => {
        logger.debug('ChatApp received config change')
        if (!hasWorkflowMetaRef.current && res && (res.name || res.title)) {
          setTitle(res.name || res.title)
        }
      }

      const handleMsgContentChange = (res) => {
        const { chatsContent, type } = res
        logger.debug('ChatApp received message content change', type, Array.isArray(chatsContent) ? chatsContent.length : 0)
        if (!hasWorkflowMetaRef.current && Array.isArray(chatsContent)) {
          for (let i = chatsContent.length - 1; i >= 0; i--) {
            const m = chatsContent[i]
            if (!m?.is_from_self && (m?.from_name || m?.bot_name)) {
              setTitle(m.from_name || m.bot_name)
              break
            }
          }
        }
      }

      eventHub.addComponentListener(componentId.current, 'client_configChange', handleConfigChange)
      eventHub.addComponentListener(componentId.current, 'client_msgContentChange', handleMsgContentChange)

      setChatInitialized(true)
      
    } catch (error) {
      setError('初始化聊天系统失败')
      console.error('Error initializing chat system:', error)
    }
  }

  const initializeAppToken = async () => {
    try {
      logger.debug('ChatApp fetching app-specific token')
      
      let demoToken = ''
      let workflowMeta = undefined
      
      if (app.access_type === 'ws') {
        try {
          // Create a custom token request with app-specific credentials
          const tokenRequest = {
            secretId: app.tencent_secret_id,
            secretKey: app.tencent_secret_key,
            appId: app.tencent_app_id
          }
          
          // Make token request with app-specific credentials using POST
          const response = await fetch('/getDemoToken', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(tokenRequest)
          })
          
          if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`)
          }
          
          const res = await response.json()
          logger.debug('ChatApp received token response', res)
          
          if (res && res.data && res.data.apiResponse && res.data.apiResponse.Token) {
            demoToken = res.data.apiResponse.Token
          }
          
          const api = res && res.data && res.data.apiResponse
          if (api) {
            const wfName = api.WorkflowName || (api.SingleWorkflow && api.SingleWorkflow.WorkflowName)
            const wfDesc = api.WorkflowDesc || (api.SingleWorkflow && api.SingleWorkflow.WorkflowDesc)
            if (wfName || wfDesc) {
              workflowMeta = { name: wfName || '', desc: wfDesc || '' }
            }
          }
        } catch (error) {
          logger.error('获取应用token失败:', error)
          throw error
        }
      }
      
      const result = {
        type: 5,
        token: demoToken,
        access: app.access_type
      }
      
      // Store token and workflow meta
      window.webimToken = [result]
      if (workflowMeta) {
        window.$workflowMeta = workflowMeta
        hasWorkflowMetaRef.current = true
        logger.debug('ChatApp workflow meta captured')
      }
      
      logger.debug('ChatApp token initialized')
      
    } catch (error) {
      logger.error('Failed to initialize app token:', error)
      throw error
    }
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      eventHub.offComponentEvents(componentId.current)
      if (app) {
        if (app.access_type === 'ws') {
          clientData.destroy()
        } else {
          sseManager.destroy()
        }
      }
      
      clearRuntimeEnv()
    }
  }, [app])

  // Update page title and meta
  useEffect(() => {
    const pageTitle = title && title.trim().length > 0 ? title.trim() : DEFAULT_META_TEXT
    document.title = pageTitle

    const descriptionContent = subtitle && subtitle.trim().length > 0 ? subtitle.trim() : DEFAULT_META_TEXT
    let descriptionTag = document.querySelector('meta[name="description"]')
    if (!descriptionTag) {
      descriptionTag = document.createElement('meta')
      descriptionTag.setAttribute('name', 'description')
      document.head.appendChild(descriptionTag)
    }
    descriptionTag.setAttribute('content', descriptionContent)
  }, [title, subtitle])

  const handleSendQuestion = (question) => {
    logger.debug('ChatApp onSendQuestion triggered')
    
    if (app.access_type === 'ws') {
      clientData.triggerSendMsg(question)
    } else {
      sseManager.sseSendMsg(question)
    }
  }

  const toggleSidebar = () => {
    if (isSidebarOpen) {
      setIsClosing(true)
      setIsSidebarOpen(false)
      setTimeout(() => {
        setIsClosing(false)
      }, 300)
    } else {
      setIsSidebarOpen(true)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <LoadingSpinner size="50" speed="0.7" className="large" />
          <div className="mt-4 text-gray-600">正在加载应用...</div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-600 text-lg mb-4">{error}</div>
          <button
            onClick={() => navigate('/')}
            className="text-indigo-600 hover:text-indigo-500"
          >
            返回首页
          </button>
        </div>
      </div>
    )
  }

  if (!chatInitialized) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <LoadingSpinner size="50" speed="0.7" className="large" />
          <div className="mt-4 text-gray-600">正在初始化聊天界面...</div>
        </div>
      </div>
    )
  }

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
  )
}

export default ChatApp
