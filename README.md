# Claude Code Launcher - Serveur HTTP Simple

Un serveur HTTP qui permet de lancer Claude Code avec des tâches spécifiques et de lister les projets du répertoire home.

## 🚀 Installation

### Prérequis
- Node.js (version 16 ou supérieure)
- Claude Code installé et accessible
- WSL (pour le lancement dans de nouveaux terminaux Windows)

### Installation
```bash
git clone <repository-url>
cd os-mcp
npm install
npm start
```

Le serveur démarre par défaut sur **http://127.0.0.1:3001**

## 🔧 Configuration

### Démarrage
```bash
# Démarrage par défaut (port 3001, sécurité activée)
npm start

# Port personnalisé
node src/index.js --port=8080

# Désactiver l'authentification (NON RECOMMANDÉ)
node src/index.js --no-security

# Bind sur toutes les interfaces
node src/index.js --host=0.0.0.0
```

### Première utilisation
Au premier démarrage, une clé API est automatiquement générée :
```
Nouvelle clé API générée: abc123def456...
IMPORTANT: Sauvegardez cette clé, elle ne sera plus affichée
```

## 🔐 Authentification

### Utilisation de la clé API
```bash
# Via header Authorization
curl -H "Authorization: Bearer YOUR_API_KEY" ...

# Via header x-api-key
curl -H "x-api-key: YOUR_API_KEY" ...
```

### Gestion des clés
```bash
# Générer une nouvelle clé
node scripts/manage-keys.js generate

# Lister les clés
node scripts/manage-keys.js list

# Tester une clé
node scripts/manage-keys.js test YOUR_KEY
```

## 🛠️ Outils disponibles

### 1. `claude_code_launch`
Lance Claude Code avec une tâche dans un nouveau terminal.

**Paramètres :**
- `task` (requis) : La tâche à donner à Claude Code
- `project_path` (optionnel) : Chemin du projet relatif à ~ (défaut: '.')

**Exemple :**
```bash
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "claude_code_launch",
    "arguments": {
      "task": "Fix the bug in the login component",
      "project_path": "my-react-app"
    }
  }'
```

### 2. `list_projects`
Liste les dossiers dans le répertoire home (~).

**Paramètres :**
- `filter` (optionnel) : Filtre pour les noms de dossiers

**Exemple :**
```bash
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "list_projects",
    "arguments": {
      "filter": "react"
    }
  }'
```

## 📝 API REST

### Endpoints

#### GET /health
Check de santé du serveur (pas d'authentification requise).
```bash
curl http://127.0.0.1:3001/health
# Réponse: {"status":"ok","service":"claude-code-mcp-server"}
```

#### POST /api/tools
Liste les outils disponibles.
```bash
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/tools
```

#### POST /api/call
Appelle un outil spécifique.
```bash
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "nom_outil",
    "arguments": { ... }
  }'
```

#### GET /admin/keys
Liste les clés API (masquées).
```bash
curl -H "x-api-key: YOUR_KEY" http://127.0.0.1:3001/admin/keys
```

### Format de réponse
```json
{
  "content": [
    {
      "type": "text",
      "text": "Résultat de l'opération"
    }
  ]
}
```

## 🌐 WebSocket

Le serveur supporte les connexions WebSocket.

### Exemple JavaScript
```javascript
const ws = new WebSocket('ws://127.0.0.1:3001');

ws.onopen = function() {
  // Lister les outils
  ws.send(JSON.stringify({
    method: 'tools/list',
    headers: { 'x-api-key': 'YOUR_KEY' }
  }));
  
  // Lancer Claude Code
  ws.send(JSON.stringify({
    method: 'tools/call',
    params: {
      name: 'claude_code_launch',
      arguments: {
        task: 'Review this code for security issues',
        project_path: 'my-project'
      }
    },
    headers: { 'x-api-key': 'YOUR_KEY' }
  }));
};

ws.onmessage = function(event) {
  const response = JSON.parse(event.data);
  console.log('Réponse:', response);
};
```

## 🎯 Fonctionnement du lancement de terminal

### Dans WSL
Le serveur détecte automatiquement le terminal disponible :

1. **Windows Terminal (wt.exe)** - Priorité 1
   ```bash
   wt.exe -d "/path/to/project" bash -c "claude-code ..."
   ```

2. **CMD Windows** - Fallback
   ```bash
   cmd.exe /c start cmd /k "wsl -e bash -c ..."
   ```

3. **GNOME Terminal** - Fallback Linux
   ```bash
   gnome-terminal --working-directory="..." -- bash -c "..."
   ```

4. **Exécution directe** - Dernier recours
   Si aucun terminal n'est trouvé, Claude Code s'exécute directement.

### Avantages
- **Nouveau terminal** : Claude Code s'exécute dans sa propre fenêtre
- **Répertoire de travail** : Automatiquement dans le dossier du projet
- **Détaché** : Le serveur continue à fonctionner indépendamment

## 🔧 Intégration avec Claude Code

Pour utiliser ce serveur avec Claude Code, ajoutez cette configuration :

### Configuration MCP
```json
{
  "mcpServers": {
    "claude-code-launcher": {
      "transport": "http",
      "url": "http://127.0.0.1:3001",
      "headers": {
        "x-api-key": "YOUR_API_KEY"
      }
    }
  }
}
```

### Localisation du fichier
```bash
# Sur macOS/Linux
~/.config/claude-code/config.json

# Sur Windows
%APPDATA%\claude-code\config.json
```

## 🎪 Exemples d'utilisation

### Scénarios typiques

#### 1. Lancer Claude Code sur un projet React
```bash
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "claude_code_launch",
    "arguments": {
      "task": "Add TypeScript support to this React project",
      "project_path": "my-react-app"
    }
  }'
```

#### 2. Debugging d'une API Node.js
```bash
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "claude_code_launch",
    "arguments": {
      "task": "Debug the authentication middleware that returns 500 errors",
      "project_path": "backend-api"
    }
  }'
```

#### 3. Refactoring de code
```bash
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "claude_code_launch",
    "arguments": {
      "task": "Refactor the user service to use dependency injection",
      "project_path": "microservices/user-service"
    }
  }'
```

#### 4. Recherche de projets
```bash
# Lister tous les projets
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "list_projects",
    "arguments": {}
  }'

# Filtrer les projets React
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "list_projects",
    "arguments": {
      "filter": "react"
    }
  }'
```

## 🐛 Dépannage

### Problèmes courants

1. **Nouveau terminal ne s'ouvre pas :**
   - Vérifiez que vous êtes dans WSL
   - Assurez-vous que Windows Terminal est installé
   - Fallback : la commande s'exécute directement

2. **Clé API refusée :**
   ```bash
   # Vérifier la clé
   node scripts/manage-keys.js test YOUR_KEY
   ```

3. **Projet non trouvé :**
   - Vérifiez le chemin relatif à ~
   - Utilisez `list_projects` pour voir les dossiers disponibles

4. **Port déjà utilisé :**
   ```bash
   node src/index.js --port=3002
   ```

### Tests de connectivité
```bash
# Test de santé
curl http://127.0.0.1:3001/health

# Test d'authentification
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/tools

# Test complet
curl -H "x-api-key: YOUR_KEY" -X POST http://127.0.0.1:3001/api/call \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "list_projects",
    "arguments": {}
  }'
```

## 🔒 Sécurité

### Niveau de sécurité
- **Authentification API** : Seule protection active
- **Accès complet** : Avec une clé valide, accès total au système
- **Pas de restrictions** : Aucun filtrage de commandes ou chemins

### Recommandations
- **Réseau local uniquement** : Ne pas exposer sur Internet
- **Clés sécurisées** : Stocker les clés API en sécurité
- **Environnement de confiance** : Utiliser seulement dans un environnement sûr

### Désactiver la sécurité
```bash
# ATTENTION: Pas d'authentification
node src/index.js --no-security
```

## 🤝 Support

1. Vérifiez ce README
2. Testez avec les exemples fournis  
3. Consultez les logs du serveur
4. Ouvrez une issue si nécessaire

---

**Version :** 1.0.0  
**Licence :** MIT  
**Port par défaut :** 3001  
**Sécurité :** API Key uniquement