import React, { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { db } from '../lib/supabase'
import { isValidSlug, cleanSlug } from '../utils/slugGenerator'
import { ArrowLeftIcon, TrashIcon } from '@heroicons/react/24/outline'

const EditApp = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { slug } = useParams()
  
  const [app, setApp] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    tencent_secret_id: '',
    tencent_secret_key: '',
    tencent_app_id: '',
    access_type: 'ws',
    ws_base_url: '',
    sse_base_url: '',
    is_active: true
  })
  
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  useEffect(() => {
    loadApp()
  }, [slug, user])

  const loadApp = async () => {
    try {
      setLoading(true)
      const { data, error } = await db.getAppBySlug(slug)
      
      if (error || !data) {
        setError('应用不存在或无权访问')
        return
      }

      // Check if user owns this app
      if (data.user_id !== user.id) {
        setError('无权编辑此应用')
        return
      }

      setApp(data)
      setFormData({
        name: data.name || '',
        slug: data.slug || '',
        description: data.description || '',
        tencent_secret_id: data.tencent_secret_id || '',
        tencent_secret_key: data.tencent_secret_key || '',
        tencent_app_id: data.tencent_app_id || '',
        access_type: data.access_type || 'ws',
        ws_base_url: data.ws_base_url || '',
        sse_base_url: data.sse_base_url || '',
        is_active: data.is_active !== false
      })
    } catch (error) {
      setError('加载应用失败')
      console.error('Error loading app:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    
    let newValue = type === 'checkbox' ? checked : value
    
    // Clean slug when manually edited
    if (name === 'slug') {
      newValue = cleanSlug(value)
    }
    
    setFormData(prev => ({
      ...prev,
      [name]: newValue
    }))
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
      setSaving(true)
      setError('')
      
      const updateData = {
        name: formData.name.trim(),
        slug: formData.slug.trim(),
        description: formData.description.trim() || null,
        tencent_secret_id: formData.tencent_secret_id.trim(),
        tencent_secret_key: formData.tencent_secret_key.trim(),
        tencent_app_id: formData.tencent_app_id.trim(),
        access_type: formData.access_type,
        ws_base_url: formData.ws_base_url.trim(),
        sse_base_url: formData.sse_base_url.trim(),
        is_active: formData.is_active
      }
      
      const { error } = await db.updateApp(app.id, updateData)
      
      if (error) {
        if (error.code === '23505') { // Unique constraint violation
          setError('该 Slug 已被使用，请选择其他 Slug')
        } else {
          setError('更新应用失败: ' + error.message)
        }
      } else {
        // If slug changed, navigate to new URL
        if (formData.slug !== app.slug) {
          navigate(`/apps/${formData.slug}/edit`)
        } else {
          navigate('/dashboard')
        }
      }
    } catch (error) {
      setError('更新应用失败')
      console.error('Error updating app:', error)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    try {
      setDeleting(true)
      const { error } = await db.deleteApp(app.id)
      
      if (error) {
        setError('删除应用失败: ' + error.message)
      } else {
        navigate('/dashboard')
      }
    } catch (error) {
      setError('删除应用失败')
      console.error('Error deleting app:', error)
    } finally {
      setDeleting(false)
      setShowDeleteConfirm(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">加载中...</p>
        </div>
      </div>
    )
  }

  if (error && !app) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => navigate('/dashboard')}
            className="text-indigo-600 hover:text-indigo-500"
          >
            返回仪表板
          </button>
        </div>
      </div>
    )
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
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">编辑应用</h1>
              <p className="mt-2 text-sm text-gray-600">
                修改您的聊天机器人应用配置
              </p>
            </div>
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center px-3 py-2 border border-red-300 shadow-sm text-sm leading-4 font-medium rounded-md text-red-700 bg-white hover:bg-red-50"
            >
              <TrashIcon className="h-4 w-4 mr-1" />
              删除应用
            </button>
          </div>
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

                <div className="flex items-center">
                  <input
                    id="is_active"
                    name="is_active"
                    type="checkbox"
                    className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
                    checked={formData.is_active}
                    onChange={handleChange}
                  />
                  <label htmlFor="is_active" className="ml-2 block text-sm text-gray-900">
                    启用应用
                  </label>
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
                disabled={saving}
                className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? '保存中...' : '保存更改'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3 text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100">
                <TrashIcon className="h-6 w-6 text-red-600" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mt-4">删除应用</h3>
              <div className="mt-2 px-7 py-3">
                <p className="text-sm text-gray-500">
                  确定要删除应用 "{app?.name}" 吗？此操作无法撤销，所有相关的聊天记录也将被删除。
                </p>
              </div>
              <div className="items-center px-4 py-3">
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="px-4 py-2 bg-red-600 text-white text-base font-medium rounded-md w-full shadow-sm hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed mb-2"
                >
                  {deleting ? '删除中...' : '确认删除'}
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-4 py-2 bg-gray-300 text-gray-800 text-base font-medium rounded-md w-full shadow-sm hover:bg-gray-400"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default EditApp