const path = require('path');
const webpack = require('webpack');
const dotenv = require('dotenv');
const fs = require('fs');

const ENV_FILES = [
  '../.env.local',
  '../.env.development.local',
  '../.env.development',
  '../.env'
];

const RESERVED_ENV_KEYS = new Set(['NODE_ENV', 'BABEL_ENV']);
const PUBLIC_ENV_PREFIXES = ['REACT_APP_', 'NEXT_PUBLIC_', 'PUBLIC_', 'VITE_'];

const appendEnvEntries = (target, source = {}) => {
  Object.entries(source).forEach(([key, value]) => {
    if (!key || RESERVED_ENV_KEYS.has(key) || typeof value === 'undefined') {
      return;
    }
    target[key] = value;
  });
};

const applyToProcessEnv = (source = {}, { overwrite = false } = {}) => {
  Object.entries(source).forEach(([key, value]) => {
    if (!key || RESERVED_ENV_KEYS.has(key) || typeof value === 'undefined') {
      return;
    }

    if (overwrite || !Object.prototype.hasOwnProperty.call(process.env, key)) {
      process.env[key] = value;
    }
  });
};

const loadEnvFromFiles = () => {
  const collected = {};

  ENV_FILES.forEach((relativePath) => {
    const envPath = path.join(__dirname, relativePath);
    try {
      if (!fs.existsSync(envPath)) {
        return;
      }

      const result = dotenv.config({
        path: envPath,
        processEnv: {},
        override: true
      });

      if (result.parsed) {
        appendEnvEntries(collected, result.parsed);
      }
    } catch (error) {
      console.warn(`[dev-server] Unable to read ${envPath}:`, error.message);
    }
  });

  return collected;
};

const mergeWithProcessEnv = (base = {}) => {
  const merged = { ...base };
  appendEnvEntries(merged, process.env);
  return merged;
};

const loadMergedEnv = () => mergeWithProcessEnv(loadEnvFromFiles());

// Load environment variables from available env files (later files override earlier ones)
const env = loadMergedEnv();
applyToProcessEnv(env);

// Also load environment variables at runtime for the middleware
function getEnvVars() {
  const merged = loadMergedEnv();
  applyToProcessEnv(merged);
  return merged;
}

// Ensure dev-friendly NODE_ENV for tooling like React Refresh
process.env.NODE_ENV = 'development';

const { merge } = require('webpack-merge');
const baseWebpackConfig = require('./webpack.base.conf.js');
const ReactRefreshWebpackPlugin = require('@pmmmwh/react-refresh-webpack-plugin');

const devWebpackConfig = merge(baseWebpackConfig, {
  mode: 'development',
  devtool: 'eval-cheap-module-source-map',
  devServer: {
    port: 3000,
    hot: true,
    open: false,
    historyApiFallback: true,
    static: {
      directory: path.join(__dirname, '../public')
    },
    setupMiddlewares: (middlewares, devServer) => {
      if (!devServer) {
        throw new Error('webpack-dev-server is not defined');
      }

      // Simple test endpoint
      devServer.app.get('/test', (req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ 
          message: 'Test endpoint works',
          timestamp: new Date().toISOString()
        }));
      });

      // Serve embed.min.js with proper headers
      devServer.app.get('/embed.min.js', (req, res) => {
        const fs = require('fs');
        const embedPath = path.join(__dirname, '../public/embed.min.js');
        
        try {
          const embedContent = fs.readFileSync(embedPath, 'utf8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(embedContent);
        } catch (error) {
          console.error('Error serving embed.min.js:', error);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'text/plain');
          res.end('Error loading embed script');
        }
      });

      // 添加获取token的API路由 - 支持动态配置
      // 支持 POST 请求以接收应用特定的配置
      devServer.app.post('/getDemoToken', async (req, res) => {
        try {
          // Load environment variables at runtime
          const runtimeEnv = getEnvVars();
          let config = {
            secretId: (runtimeEnv.TENCENT_SECRET_ID || '').trim(),
            secretKey: (runtimeEnv.TENCENT_SECRET_KEY || '').trim(),
            appId: (runtimeEnv.TENCENT_APP_ID || '').trim()
          };

          // 如果请求体包含应用特定的配置，使用它们
          if (req.body && typeof req.body === 'object') {
            if (req.body.secretId) config.secretId = req.body.secretId.trim();
            if (req.body.secretKey) config.secretKey = req.body.secretKey.trim();
            if (req.body.appId) config.appId = req.body.appId.trim();
          }
          
          console.log('【getDemoToken POST】---config--->', { 
            secretId: config.secretId ? '***' + config.secretId.slice(-8) : 'undefined',
            secretKey: config.secretKey ? '***' + config.secretKey.slice(-8) : 'undefined',
            appId: config.appId ? '***' + config.appId.slice(-8) : 'undefined'
          });
          
          // Check if configuration is valid
          const missingConfig = !config.secretId || !config.secretKey || !config.appId;

          // If required config is missing, short-circuit with a mock response so local dev keeps running
          if (missingConfig) {
            const mockResponse = {
              Token: 'mock-token-local-dev',
              ExpireTime: Math.floor(Date.now() / 1000) + 3600,
              Pattern: 'mock'
            };
            console.warn('[dev-server] Tencent credentials missing. Responding with mock token for local development.');
            res.statusCode = 200;
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ data: { apiResponse: mockResponse }, warning: 'Tencent credentials not configured. Returning mock token.' }));
            return;
          }
          
          // If we have placeholder credentials, return a mock response
          if (config.secretId === 'your-tencent-secret-id-here') {
            const mockResponse = {
              Token: 'mock-token-for-testing',
              ExpireTime: Math.floor(Date.now() / 1000) + 3600
            };
            console.log('【getDemoToken POST】---mock response--->', mockResponse);
            res.statusCode = 200;
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ data: { apiResponse: mockResponse } }));
            return;
          }
          
          // Real API call
          const TencentCloudCommon = require('tencentcloud-sdk-nodejs-common');
          const CommonClient = TencentCloudCommon.CommonClient;
          
          const clientConfig = {
            credential: {
              secretId: config.secretId,
              secretKey: config.secretKey
            },
            region: 'ap-guangzhou',
            profile: {
              httpProfile: {
                endpoint: 'lke.ap-guangzhou.tencentcloudapi.com'
              }
            }
          };

          const client = new CommonClient(
            'lke.ap-guangzhou.tencentcloudapi.com',
            '2023-11-30',
            clientConfig
          );
          
          const params = {
            'Type': 5,
            'BotAppKey': config.appId,
            'VisitorBizId': config.appId.substring(0, 5)
          };
          
          console.log('【getDemoToken POST】---req--->', params);
          const apiResponse = await client.request('GetWsToken', params);
          console.log('【getDemoToken POST】---rep--->', apiResponse);

          res.statusCode = 200;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ data: { apiResponse } }));
        } catch (error) {
          console.error('❌ GetDemoToken POST error:', error);
          console.error('❌ Error stack:', error.stack);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ 
            error: error.message,
            stack: error.stack
          }));
        }
      });

      // 保持 GET 请求的向后兼容性
      devServer.app.get('/getDemoToken', async (req, res) => {
        try {
          // Load environment variables at runtime
          const runtimeEnv = getEnvVars();
          const config = {
            secretId: (runtimeEnv.TENCENT_SECRET_ID || '').trim(),
            secretKey: (runtimeEnv.TENCENT_SECRET_KEY || '').trim(),
            appId: (runtimeEnv.TENCENT_APP_ID || '').trim()
          };
          
          console.log('【getDemoToken GET】---config--->', { 
            secretId: config.secretId ? '***' + config.secretId.slice(-8) : 'undefined',
            secretKey: config.secretKey ? '***' + config.secretKey.slice(-8) : 'undefined',
            appId: config.appId ? '***' + config.appId.slice(-8) : 'undefined'
          });
          
          // Check if configuration is valid
          const missingConfig = !config.secretId || !config.secretKey || !config.appId;

          // If required config is missing, short-circuit with a mock response so local dev keeps running
          if (missingConfig) {
            const mockResponse = {
              Token: 'mock-token-local-dev',
              ExpireTime: Math.floor(Date.now() / 1000) + 3600,
              Pattern: 'mock'
            };
            console.warn('[dev-server] Tencent credentials missing. Responding with mock token for local development.');
            res.statusCode = 200;
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ data: { apiResponse: mockResponse }, warning: 'Tencent credentials not configured. Returning mock token.' }));
            return;
          }
          
          // If we have placeholder credentials, return a mock response
          if (config.secretId === 'your-tencent-secret-id-here') {
            const mockResponse = {
              Token: 'mock-token-for-testing',
              ExpireTime: Math.floor(Date.now() / 1000) + 3600
            };
            console.log('【getDemoToken GET】---mock response--->', mockResponse);
            res.statusCode = 200;
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ data: { apiResponse: mockResponse } }));
            return;
          }
          
          // Real API call
          const TencentCloudCommon = require('tencentcloud-sdk-nodejs-common');
          const CommonClient = TencentCloudCommon.CommonClient;
          
          const clientConfig = {
            credential: {
              secretId: config.secretId,
              secretKey: config.secretKey
            },
            region: 'ap-guangzhou',
            profile: {
              httpProfile: {
                endpoint: 'lke.ap-guangzhou.tencentcloudapi.com'
              }
            }
          };

          const client = new CommonClient(
            'lke.ap-guangzhou.tencentcloudapi.com',
            '2023-11-30',
            clientConfig
          );
          
          const params = {
            'Type': 5,
            'BotAppKey': config.appId,
            'VisitorBizId': config.appId.substring(0, 5)
          };
          
          console.log('【getDemoToken GET】---req--->', params);
          const apiResponse = await client.request('GetWsToken', params);
          console.log('【getDemoToken GET】---rep--->', apiResponse);

          res.statusCode = 200;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ data: { apiResponse } }));
        } catch (error) {
          console.error('❌ GetDemoToken GET error:', error);
          console.error('❌ Error stack:', error.stack);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ 
            error: error.message,
            stack: error.stack
          }));
        }
      });

      return middlewares;
    }
  },
  plugins: [
    new ReactRefreshWebpackPlugin(),
    new webpack.HotModuleReplacementPlugin(),
    ...(() => {
      const clientSafeEnv = Object.entries(env || {}).reduce((acc, [key, value]) => {
        if (PUBLIC_ENV_PREFIXES.some(prefix => key.startsWith(prefix))) {
          acc[`process.env.${key}`] = JSON.stringify(value);
        }
        return acc;
      }, {});

      return Object.keys(clientSafeEnv).length
        ? [new webpack.DefinePlugin(clientSafeEnv)]
        : [];
    })()
  ].flat()
});

module.exports = devWebpackConfig;
