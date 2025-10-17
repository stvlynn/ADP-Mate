import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { db } from '../lib/supabase'
import { generateSlug, isValidSlug, cleanSlug } from '../utils/slugGenerator'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'

const CreateApp = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    tencent_secret_id: '',
    tencent_secret_key: '',
    tencent_app_id: '',
    access_type: 'ws',
    ws_base_url: 'wss://wss.lke.cloud.tencent.com',
    sse_base_url: 'https://wss.lke.cloud.tencent.com'
  })
  
  const [slugGenerated, setSlugGenerated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))

    // Auto-generate slug when name changes (only if slug hasn't been manually set)
    if (name === 'name' && !slugGenerated) {
      const autoSlug = generateSlug(value, user.id)
      setFormData(prev => ({
        ...prev,
        slug: autoSlug
      }))
    }

    // Clean slug when manually edited
    if (name === 'slug') {
      setSlugGenerated(true)
      const cleaned = cleanSlug(value)
      if (cleaned !== value) {
        setFormData(prev => ({
          ...prev,
          slug: cleaned
        }))
      }
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    // Validation
    if (!formData.name.trim()) {
      setError('请输入应用名称')
      return
    }
    
    if (!formData.slug.trim()) {
      setError('请输入应用 Slug')
      return
    }
    
    if (!isValidSlug(formData.slug)) {
      setError('Slug 格式不正确。只能包含小写字母、数字和连字符，长度为3-50个字符')
      return
    }
    
    if (!formData.tencent_secret_id.trim() || 
        !formData.tencent_secret_key.trim() || 
        !formData.tencent_app_id.trim()) {
      setError('请填写所有腾讯云 API 配置')
      return
    }

    try {
      setLoading(true)
      setError('')
      
      const appData = {
        user_id: user.id,
        name: formData.name.trim(),
        slug: formData.slug.trim(),
        description: formData.description.trim() || null,
        tencent_secret_id: formData.tencent_secret_id.trim(),
        tencent_secret_key: formData.tencent_secret_key.trim(),
        tencent_app_id: formData.tencent_app_id.trim(),
        access_type: formData.access_type,
        ws_base_url: formData.ws_base_url.trim(),
        sse_base_url: formData.sse_base_url.trim(),
        is_active: true
      }
      
      const { data, error } = await db.createApp(appData)
      
      if (error) {
        if (error.code === '23505') { // Unique constraint violation
          setError('该 Slug 已被使用，请选择其他 Slug')
        } else {
          setError('创建应用失败: ' + error.message)
        }
      } else {
        navigate('/dashboard')
      }
    } catch (error) {
      setError('创建应用失败')
      console.error('Error creating app:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate('/dashboard')}
            className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700 mb-4"
          >
            <ArrowLeftIcon className="h-4 w-4 mr-1" />
            返回仪表板
          </button>
          <h1 className="text-3xl font-bold text-gray-900">创建新应用</h1>
          <p className="mt-2 text-sm text-gray-600">
            配置您的聊天机器人应用
          </p>
        </div>

        {/* Form */}
        <div className="bg-white shadow rounded-lg">
          <form onSubmit={handleSubmit} className="space-y-6 p-6">
            {error && (
              <div className="rounded-md bg-red-50 p-4">
                <div className="text-sm text-red-700">{error}</div>
              </div>
            )}

            {/* Basic Information */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">基本信息</h3>
              
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                    应用名称 *
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    required
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    placeholder="输入应用名称"
                    value={formData.name}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label htmlFor="slug" className="block text-sm font-medium text-gray-700">
                    应用 Slug *
                  </label>
                  <div className="mt-1">
                    <input
                      type="text"
                      id="slug"
                      name="slug"
                      required
                      className="block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                      placeholder="app-slug"
                      value={formData.slug}
                      onChange={handleChange}
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      用于访问链接: /chat/{formData.slug || 'your-slug'}
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="description" className="block text-sm font-medium text-gray-700">
                    应用描述
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    rows={3}
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    placeholder="描述您的聊天机器人应用"
                    value={formData.description}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </div>

            {/* Tencent Cloud Configuration */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">腾讯云 API 配置</h3>
              
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label htmlFor="tencent_secret_id" className="block text-sm font-medium text-gray-700">
                    Secret ID *
                  </label>
                  <input
                    type="text"
                    id="tencent_secret_id"
                    name="tencent_secret_id"
                    required
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    placeholder="输入腾讯云 Secret ID"
                    value={formData.tencent_secret_id}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label htmlFor="tencent_secret_key" className="block text-sm font-medium text-gray-700">
                    Secret Key *
                  </label>
                  <input
                    type="password"
                    id="tencent_secret_key"
                    name="tencent_secret_key"
                    required
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    placeholder="输入腾讯云 Secret Key"
                    value={formData.tencent_secret_key}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label htmlFor="tencent_app_id" className="block text-sm font-medium text-gray-700">
                    App ID *
                  </label>
                  <input
                    type="text"
                    id="tencent_app_id"
                    name="tencent_app_id"
                    required
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    placeholder="输入腾讯云 App ID"
                    value={formData.tencent_app_id}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </div>

            {/* Connection Configuration */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">连接配置</h3>
              
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label htmlFor="access_type" className="block text-sm font-medium text-gray-700">
                    访问类型
                  </label>
                  <select
                    id="access_type"
                    name="access_type"
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    value={formData.access_type}
                    onChange={handleChange}
                  >
                    <option value="ws">WebSocket</option>
                    <option value="sse">Server-Sent Events</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="ws_base_url" className="block text-sm font-medium text-gray-700">
                    WebSocket Base URL
                  </label>
                  <input
                    type="url"
                    id="ws_base_url"
                    name="ws_base_url"
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    value={formData.ws_base_url}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label htmlFor="sse_base_url" className="block text-sm font-medium text-gray-700">
                    SSE Base URL
                  </label>
                  <input
                    type="url"
                    id="sse_base_url"
                    name="sse_base_url"
                    className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    value={formData.sse_base_url}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? '创建中...' : '创建应用'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

export default CreateApp