import http from 'http';
import fs from 'fs';
import path from 'path';
import { CommonClient } from 'tencentcloud-sdk-nodejs-common';
import config from './static';

// Configuration interface for the server
interface ServerConfig {
  secretId: string;
  secretKey: string;
  appId: string;
}

// API Response interface
interface ApiResponse {
  Token?: string;
  ExpireTime?: number;
  InputLenLimit?: number;
  RequestId?: string;
  Balance?: number;
  Pattern?: string;
  SingleWorkflow?: {
    IsEnable: boolean;
    Status: string;
    WorkflowDesc: string;
    WorkflowId: string;
    WorkflowName: string;
  };
}

// Helper function to serve static files
function serveStaticFile(filePath: string, res: http.ServerResponse): void {
  const extname = path.extname(filePath).toLowerCase();
  const mimeTypes: { [key: string]: string } = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.wav': 'audio/wav',
    '.mp4': 'video/mp4',
    '.woff': 'application/font-woff',
    '.ttf': 'application/font-ttf',
    '.eot': 'application/vnd.ms-fontobject',
    '.otf': 'application/font-otf',
    '.wasm': 'application/wasm'
  };

  const contentType = mimeTypes[extname] || 'application/octet-stream';

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code === 'ENOENT') {
        res.writeHead(404);
        res.end('File not found');
      } else {
        res.writeHead(500);
        res.end(`Server Error: ${error.code}`);
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
}

// Request handler function
async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const url = req.url || '/';
  
  if (url === '/getDemoToken') {
    try {
      console.log('【getDemoToken】---config--->', {
        secretId: config.secretId ? '***' + config.secretId.slice(-8) : 'undefined',
        secretKey: config.secretKey ? '***' + config.secretKey.slice(-8) : 'undefined',
        appId: config.appId ? '***' + config.appId.slice(-8) : 'undefined'
      });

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

      console.log('【getDemoToken】---req--->', params);
      const apiResponse: ApiResponse = await client.request('GetWsToken', params);
      console.log('【getDemoToken】---rep--->', apiResponse);

      res.statusCode = 200;
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ apiResponse }));
    } catch (error) {
      console.error('❌ GetDemoToken error:', error);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Unknown error'
      }));
    }
  } else {
    // Serve static files from the build directory
    const buildDir = path.join(__dirname, '..', 'dist');
    let filePath = path.join(buildDir, url === '/' ? 'index.html' : url);
    
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      // For React Router, serve index.html for all non-API routes
      filePath = path.join(buildDir, 'index.html');
    }
    
    // Ensure the file path is within the build directory (security check)
    const resolvedPath = path.resolve(filePath);
    const resolvedBuildDir = path.resolve(buildDir);
    
    if (!resolvedPath.startsWith(resolvedBuildDir)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }
    
    serveStaticFile(filePath, res);
  }
}

// Create HTTP server
const server = http.createServer(handleRequest);

const port = 3000;
server.listen(port, () => {
  console.log(`Server running at http://localhost:${port}/`);
});