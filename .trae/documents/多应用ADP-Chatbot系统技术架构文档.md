# 多应用 ADP Chatbot 系统技术架构文档

## 1. Architecture design

```mermaid
graph TD
  A[User Browser] --> B[React Frontend Application]
  B --> C[Supabase SDK]
  C --> D[Supabase Service]
  B --> E[Vercel Serverless Functions]
  E --> F[Tencent Cloud ADP API]

  subgraph "Frontend Layer"
    B
  end

  subgraph "Serverless Layer"
    E
  end

  subgraph "Backend Services"
    D
    F
  end

  subgraph "Supabase Service Details"
    D --> G[Authentication]
    D --> H[PostgreSQL Database]
    D --> I[Real-time Subscriptions]
  end
```

## 2. Technology Description

* Frontend: React\@18 + TypeScript\@4.9 + Tailwind CSS\@3 + Vite\@4

* Backend: Supabase (Authentication + PostgreSQL Database)

* Serverless: Vercel Functions (Token proxy for Tencent Cloud API)

* State Management: React Context + Supabase Real-time

* UI Components: Headless UI + Heroicons

## 3. Route definitions

| Route          | Purpose                     |
| -------------- | --------------------------- |
| /              | 首页，未登录用户显示登录界面，已登录用户重定向到仪表板 |
| /login         | 用户登录页面，支持邮箱密码和第三方 OAuth 登录  |
| /register      | 用户注册页面，邮箱验证和基本信息填写          |
| /dashboard     | 应用管理仪表板，显示用户所有应用和统计信息       |
| /apps/new      | 创建新应用页面，配置应用参数和腾讯云 API      |
| /apps/:id/edit | 编辑现有应用配置页面                  |
| /chat/:slug    | 基于 slug 的独立聊天页面，支持嵌入访问      |
| /settings      | 用户设置页面，个人信息和安全设置            |
| /embed/:slug   | 嵌入式聊天页面，优化的 iframe 布局       |

## 4. API definitions

### 4.1 Core API

用户认证相关（由 Supabase 提供）

```
POST /auth/v1/signup
POST /auth/v1/token
POST /auth/v1/logout
```

应用管理相关

```
GET /api/apps
```

Request Headers:

| Header Name   | Header Type | isRequired | Description                |
| ------------- | ----------- | ---------- | -------------------------- |
| Authorization | string      | true       | Bearer token from Supabase |

Response:

| Param Name | Param Type | Description |
| ---------- | ---------- | ----------- |
| apps       | Array<App> | 用户的应用列表     |
| total      | number     | 应用总数        |

```
POST /api/apps
```

Request:

| Param Name           | Param Type | isRequired | Description       |
| -------------------- | ---------- | ---------- | ----------------- |
| name                 | string     | true       | 应用名称              |
| description          | string     | false      | 应用描述              |
| slug                 | string     | false      | 自定义 slug，不提供则自动生成 |
| tencent\_secret\_id  | string     | true       | 腾讯云 API 密钥 ID     |
| tencent\_secret\_key | string     | true       | 腾讯云 API 密钥 Key    |
| tencent\_app\_id     | string     | true       | 腾讯云应用 ID          |
| access\_type         | string     | false      | 访问类型，默认 'ws'      |
| ws\_base\_url        | string     | false      | WebSocket 服务器地址   |
| sse\_base\_url       | string     | false      | SSE 服务器地址         |

Response:

| Param Name  | Param Type | Description |
| ----------- | ---------- | ----------- |
| app         | App        | 创建的应用对象     |
| embed\_code | string     | 生成的嵌入代码     |

腾讯云代理相关

```
POST /api/chat/token
```

Request:

| Param Name | Param Type | isRequired | Description |
| ---------- | ---------- | ---------- | ----------- |
| app\_slug  | string     | true       | 应用 slug 标识符 |

Response:

| Param Name  | Param Type | Description  |
| ----------- | ---------- | ------------ |
| token       | string     | 腾讯云 API 访问令牌 |
| expires\_in | number     | 令牌过期时间（秒）    |

Example Request:

```json
{
  "name": "我的客服机器人",
  "description": "用于网站客服的智能助手",
  "slug": "customer-service-bot",
  "tencent_secret_id": "AKIDxxxxx",
  "tencent_secret_key": "xxxxx",
  "tencent_app_id": "12345678"
}
```

## 5. Server architecture diagram

```mermaid
graph TD
  A[Client / Frontend] --> B[React Router]
  B --> C[Supabase Client SDK]
  B --> D[Vercel Functions]
  C --> E[Supabase Auth]
  C --> F[Supabase Database]
  D --> G[Tencent Cloud API]

  subgraph Frontend
    B
    H[Context Providers]
    I[UI Components]
  end

  subgraph Supabase Backend
    E
    F
    J[Real-time Engine]
  end

  subgraph External Services
    G
  end
```

## 6. Data model

### 6.1 Data model definition

```mermaid
erDiagram
  USERS ||--o{ APPS : owns
  APPS ||--o{ CHAT_SESSIONS : has
  CHAT_SESSIONS ||--o{ MESSAGES : contains

  USERS {
    uuid id PK
    string email
    string full_name
    string avatar_url
    timestamp created_at
    timestamp updated_at
  }

  APPS {
    uuid id PK
    uuid user_id FK
    string name
    string description
    string slug UK
    string tencent_secret_id
    string tencent_secret_key
    string tencent_app_id
    string access_type
    string ws_base_url
    string sse_base_url
    boolean is_active
    timestamp created_at
    timestamp updated_at
  }

  CHAT_SESSIONS {
    uuid id PK
    uuid app_id FK
    string session_id
    jsonb metadata
    timestamp created_at
    timestamp updated_at
  }

  MESSAGES {
    uuid id PK
    uuid session_id FK
    string role
    text content
    jsonb metadata
    timestamp created_at
  }
```

### 6.2 Data Definition Language

用户表 (users) - 由 Supabase Auth 自动管理

```sql
-- Supabase 自动创建 auth.users 表
-- 扩展用户配置表
CREATE TABLE public.user_profiles (
    id UUID REFERENCES auth.users(id) PRIMARY KEY,
    full_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 启用 RLS
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

-- 用户只能访问自己的配置
CREATE POLICY "Users can view own profile" ON public.user_profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.user_profiles
    FOR UPDATE USING (auth.uid() = id);
```

应用表 (apps)

```sql
-- 创建应用表
CREATE TABLE public.apps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    slug VARCHAR(100) UNIQUE NOT NULL,
    tencent_secret_id VARCHAR(255) NOT NULL,
    tencent_secret_key VARCHAR(255) NOT NULL,
    tencent_app_id VARCHAR(255) NOT NULL,
    access_type VARCHAR(10) DEFAULT 'ws' CHECK (access_type IN ('ws', 'sse')),
    ws_base_url VARCHAR(500) DEFAULT 'wss://wss.lke.cloud.tencent.com',
    sse_base_url VARCHAR(500) DEFAULT 'https://wss.lke.cloud.tencent.com',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_apps_user_id ON public.apps(user_id);
CREATE INDEX idx_apps_slug ON public.apps(slug);
CREATE INDEX idx_apps_created_at ON public.apps(created_at DESC);

-- 启用 RLS
ALTER TABLE public.apps ENABLE ROW LEVEL SECURITY;

-- 用户只能访问自己的应用
CREATE POLICY "Users can view own apps" ON public.apps
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own apps" ON public.apps
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own apps" ON public.apps
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own apps" ON public.apps
    FOR DELETE USING (auth.uid() = user_id);

-- 公开访问 slug 查询（用于聊天页面）
CREATE POLICY "Public can view app by slug" ON public.apps
    FOR SELECT USING (is_active = true);
```

聊天会话表 (chat\_sessions)

```sql
-- 创建聊天会话表
CREATE TABLE public.chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID REFERENCES public.apps(id) ON DELETE CASCADE NOT NULL,
    session_id VARCHAR(255) NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_chat_sessions_app_id ON public.chat_sessions(app_id);
CREATE INDEX idx_chat_sessions_session_id ON public.chat_sessions(session_id);
CREATE INDEX idx_chat_sessions_created_at ON public.chat_sessions(created_at DESC);

-- 启用 RLS
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

-- 应用所有者可以查看会话
CREATE POLICY "App owners can view sessions" ON public.chat_sessions
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.apps 
            WHERE apps.id = chat_sessions.app_id 
            AND apps.user_id = auth.uid()
        )
    );
```

消息表 (messages)

```sql
-- 创建消息表
CREATE TABLE public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.chat_sessions(id) ON DELETE CASCADE NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_messages_session_id ON public.messages(session_id);
CREATE INDEX idx_messages_created_at ON public.messages(created_at DESC);

-- 启用 RLS
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- 应用所有者可以查看消息
CREATE POLICY "App owners can view messages" ON public.messages
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.chat_sessions cs
            JOIN public.apps a ON a.id = cs.app_id
            WHERE cs.id = messages.session_id 
            AND a.user_id = auth.uid()
        )
    );
```

触发器和函数

```sql
-- 自动更新 updated_at 字段的函数
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 为相关表添加触发器
CREATE TRIGGER update_user_profiles_updated_at 
    BEFORE UPDATE ON public.user_profiles 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_apps_updated_at 
    BEFORE UPDATE ON public.apps 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_chat_sessions_updated_at 
    BEFORE UPDATE ON public.chat_sessions 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 自动生成 slug 的函数
CREATE OR REPLACE FUNCTION generate_app_slug()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.slug IS NULL OR NEW.slug = '' THEN
        NEW.slug = substring(md5(random()::text) from 1 for 8);
        -- 确保 slug 唯一性
        WHILE EXISTS (SELECT 1 FROM public.apps WHERE slug = NEW.slug) LOOP
            NEW.slug = substring(md5(random()::text) from 1 for 8);
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 为应用表添加 slug 生成触发器
CREATE TRIGGER generate_app_slug_trigger
    BEFORE INSERT ON public.apps
    FOR EACH ROW EXECUTE FUNCTION generate_app_slug();
```

