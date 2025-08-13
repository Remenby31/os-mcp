#!/usr/bin/env node

import http from 'http';
import { WebSocketServer } from 'ws';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { SecurityManager } from './security.js';

const execAsync = promisify(exec);

function parseArgs() {
  const args = process.argv.slice(2);
  const config = {
    port: 3001,
    host: '127.0.0.1',
    security: true
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      config.port = parseInt(args[i + 1]);
      i++;
    } else if (args[i].startsWith('--port=')) {
      config.port = parseInt(args[i].split('=')[1]);
    } else if (args[i] === '--host' && args[i + 1]) {
      config.host = args[i + 1];
      i++;
    } else if (args[i].startsWith('--host=')) {
      config.host = args[i].split('=')[1];
    } else if (args[i] === '--no-security') {
      config.security = false;
    }
  }

  console.error(`Configuration: port=${config.port}, host=${config.host}, security=${config.security}`);
  return config;
}

class ClaudeCodeMCPServer {
  constructor() {
    this.config = parseArgs();
    this.security = this.config.security ? new SecurityManager(this.config) : null;
    this.setupErrorHandling();
  }

  setupErrorHandling() {
    process.on('SIGINT', async () => {
      console.error('Arrêt du serveur...');
      process.exit(0);
    });
  }

  getAvailableTools() {
    return [
      {
        name: 'claude_code_launch',
        description: 'Lancer Claude Code avec une tâche et un chemin de projet',
        inputSchema: {
          type: 'object',
          properties: {
            task: {
              type: 'string',
              description: 'La tâche à donner à Claude Code',
            },
            project_path: {
              type: 'string',
              description: 'Chemin vers le projet (relatif à ~)',
              default: '.'
            }
          },
          required: ['task'],
        },
      },
      {
        name: 'list_projects',
        description: 'Lister les projets dans le répertoire home (~)',
        inputSchema: {
          type: 'object',
          properties: {
            filter: {
              type: 'string',
              description: 'Filtre optionnel pour les noms de dossiers',
              default: ''
            }
          }
        },
      }
    ];
  }

  async handleClaudeCodeLaunch(args) {
    const { task, project_path = '.' } = args;
    
    try {
      const homeDir = os.homedir();
      const fullPath = path.resolve(homeDir, project_path);
      
      // Vérifier que le chemin existe
      try {
        await fs.access(fullPath);
      } catch {
        return {
          content: [
            {
              type: 'text',
              text: `Erreur: Le chemin ${fullPath} n'existe pas`,
            },
          ],
        };
      }

      // Construire la commande claude-code
      const claudeCommand = `claude-code "${fullPath}" "${task}"`;
      
      // Détecter le terminal disponible dans WSL
      let terminalCommand;
      
      // Essayer wt (Windows Terminal) en premier
      try {
        await execAsync('which wt.exe');
        terminalCommand = `wt.exe -d "${fullPath}" bash -c "${claudeCommand}; read -p 'Press Enter to close...'"`;
      } catch {
        // Fallback vers cmd.exe
        try {
          await execAsync('which cmd.exe');
          terminalCommand = `cmd.exe /c start cmd /k "wsl -e bash -c \\"cd '${fullPath}' && ${claudeCommand}; read -p 'Press Enter to close...'\\"`;
        } catch {
          // Fallback vers gnome-terminal si disponible
          try {
            await execAsync('which gnome-terminal');
            terminalCommand = `gnome-terminal --working-directory="${fullPath}" -- bash -c "${claudeCommand}; read -p 'Press Enter to close...'"`;
          } catch {
            // Dernière option: exécuter directement (pas de nouveau terminal)
            const { stdout, stderr } = await execAsync(claudeCommand, { cwd: fullPath });
            return {
              content: [
                {
                  type: 'text',
                  text: `Claude Code exécuté directement:\nTâche: ${task}\nChemin: ${fullPath}\n\nSortie:\n${stdout}${stderr ? `\nErreurs:\n${stderr}` : ''}`,
                },
              ],
            };
          }
        }
      }

      // Lancer la commande dans le nouveau terminal
      console.error(`Lancement de Claude Code dans un nouveau terminal: ${terminalCommand}`);
      const child = spawn('bash', ['-c', terminalCommand], {
        detached: true,
        stdio: 'ignore'
      });
      
      child.unref(); // Permettre au processus parent de se terminer
      
      return {
        content: [
          {
            type: 'text',
            text: `Claude Code lancé dans un nouveau terminal\nTâche: ${task}\nChemin: ${fullPath}\nCommande: ${claudeCommand}`,
          },
        ],
      };
      
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Erreur lors du lancement de Claude Code: ${error.message}`,
          },
        ],
      };
    }
  }

  async handleListProjects(args) {
    const { filter = '' } = args;
    
    try {
      const homeDir = os.homedir();
      const items = await fs.readdir(homeDir, { withFileTypes: true });
      
      // Filtrer seulement les dossiers
      let projects = items
        .filter(item => item.isDirectory())
        .map(item => item.name);
      
      // Appliquer le filtre si fourni
      if (filter) {
        projects = projects.filter(name => 
          name.toLowerCase().includes(filter.toLowerCase())
        );
      }
      
      const projectList = projects.length > 0 
        ? projects.map(name => `📁 ${name}`).join('\n')
        : 'Aucun projet trouvé';
      
      return {
        content: [
          {
            type: 'text',
            text: `Projets dans ${homeDir}${filter ? ` (filtre: "${filter}")` : ''}:\n\n${projectList}`,
          },
        ],
      };
      
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Erreur lors de la liste des projets: ${error.message}`,
          },
        ],
      };
    }
  }

  async run() {
    await this.runHttpServer();
  }

  async runHttpServer() {
    const httpServer = http.createServer();
    
    httpServer.on('request', async (req, res) => {
      // Health check - pas d'auth requis
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', service: 'claude-code-mcp-server' }));
        return;
      }
      
      // Authentification simple pour les API
      if (this.security && req.url.startsWith('/api/')) {
        if (!this.security.authenticate(req)) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ 
            error: 'Authentication required',
            message: 'Veuillez fournir une clé API valide via header Authorization: Bearer <key> ou x-api-key: <key>'
          }));
          return;
        }
      }
      
      if (req.method === 'POST' && req.url === '/api/tools') {
        this.handleListTools(req, res);
        return;
      }
      
      if (req.method === 'POST' && req.url === '/api/call') {
        this.handleCallTool(req, res);
        return;
      }
      
      if (req.method === 'GET' && req.url === '/admin/keys' && this.security) {
        this.handleAdminKeys(req, res);
        return;
      }
      
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`
<!DOCTYPE html>
<html>
<head>
    <title>Claude Code MCP Server</title>
</head>
<body>
    <h1>Claude Code MCP Server</h1>
    <p>Serveur MCP en cours d'exécution sur le port ${this.config.port}</p>
    <p>Outils disponibles :</p>
    <ul>
        <li>claude_code_launch - Lancer Claude Code avec une tâche</li>
        <li>list_projects - Lister les projets dans le répertoire home</li>
    </ul>
    
    <h2>API HTTP</h2>
    <p>POST /api/tools - Lister les outils disponibles</p>
    <p>POST /api/call - Appeler un outil</p>
    
    <h2>Health Check</h2>
    <p><a href="/health">/health</a> - Vérifier l'état du serveur</p>
    
    <h2>Exemples</h2>
    <h3>Lancer Claude Code</h3>
    <pre>
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:${this.config.port}/api/call \\
  -H "Content-Type: application/json" \\
  -d '{
    "tool": "claude_code_launch",
    "arguments": {
      "task": "Fix the bugs in this React component",
      "project_path": "my-react-app"
    }
  }'
    </pre>
    
    <h3>Lister les projets</h3>
    <pre>
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:${this.config.port}/api/call \\
  -H "Content-Type: application/json" \\
  -d '{
    "tool": "list_projects",
    "arguments": {
      "filter": "react"
    }
  }'
    </pre>
</body>
</html>
      `);
    });

    const wss = new WebSocketServer({ server: httpServer });
    
    wss.on('connection', (ws) => {
      console.error('Nouvelle connexion WebSocket');
      
      ws.on('message', async (message) => {
        try {
          const request = JSON.parse(message.toString());
          
          // Authentification WebSocket simple
          if (this.security && !this.security.authenticate({ headers: request.headers || {} })) {
            ws.send(JSON.stringify({ error: 'Authentication required' }));
            return;
          }
          
          if (request.method === 'tools/list') {
            const tools = this.getAvailableTools();
            ws.send(JSON.stringify({ tools }));
          } else if (request.method === 'tools/call') {
            const result = await this.handleToolCall(request.params.name, request.params.arguments);
            ws.send(JSON.stringify(result));
          } else {
            ws.send(JSON.stringify({ error: 'Méthode non supportée' }));
          }
        } catch (error) {
          ws.send(JSON.stringify({ error: error.message }));
        }
      });
      
      ws.on('close', () => {
        console.error('Connexion WebSocket fermée');
      });
    });

    httpServer.listen(this.config.port, this.config.host, () => {
      console.error(`Serveur MCP Claude Code démarré sur http://${this.config.host}:${this.config.port}`);
      console.error(`WebSocket disponible sur ws://${this.config.host}:${this.config.port}`);
    });
  }

  async handleListTools(req, res) {
    try {
      const tools = this.getAvailableTools();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ tools }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  }

  async handleCallTool(req, res) {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { tool, arguments: args } = JSON.parse(body);
        const result = await this.handleToolCall(tool, args);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
      }
    });
  }

  async handleToolCall(tool, args) {
    switch (tool) {
      case 'claude_code_launch':
        return await this.handleClaudeCodeLaunch(args);
      case 'list_projects':
        return await this.handleListProjects(args);
      default:
        throw new Error(`Outil inconnu: ${tool}`);
    }
  }

  async handleAdminKeys(req, res) {
    if (!this.security) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Security not enabled' }));
      return;
    }

    try {
      if (req.method === 'GET') {
        const keys = Array.from(this.security.apiKeys).map(key => ({
          id: key.substring(0, 8) + '...'
        }));
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ keys }));
      } else if (req.method === 'POST') {
        const newKey = await this.security.addApiKey();
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 
          key: newKey,
          message: 'Nouvelle clé API créée'
        }));
      }
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  }
}

const server = new ClaudeCodeMCPServer();
server.run().catch(console.error);