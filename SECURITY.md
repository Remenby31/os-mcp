# 🔐 Guide de sécurité - Claude Code HTTP Server

## Vue d'ensemble

Ce serveur HTTP expose des outils permettant l'exécution de commandes système et l'accès aux fichiers. Une sécurisation appropriée est **cruciale** pour éviter les compromissions.

## ⚠️ Risques de sécurité

### Risques critiques
- **Exécution de code arbitraire** via `system_command`
- **Accès aux fichiers système** via `file_operations`
- **Escalade de privilèges** si exécuté avec des permissions élevées
- **Déni de service** via surcharge du serveur
- **Fuite d'informations** via les logs et réponses

### Scénarios d'attaque
1. **Injection de commandes** : `rm -rf /` via system_command
2. **Lecture de fichiers sensibles** : `/etc/passwd`, clés SSH
3. **Écriture de backdoors** : modification de fichiers système
4. **Brute force** : tentatives d'authentification répétées

## 🛡️ Système de sécurité intégré

### 1. Authentification par API Key

#### Activation par défaut
```bash
# Sécurité activée par défaut
npm start

# Désactiver la sécurité (NON RECOMMANDÉ)
npm start -- --no-security
```

#### Gestion des clés API
```bash
# Générer une nouvelle clé
node scripts/manage-keys.js generate

# Lister les clés actives
node scripts/manage-keys.js list

# Révoquer une clé
node scripts/manage-keys.js revoke <clé>

# Tester une clé
node scripts/manage-keys.js test <clé>
```

#### Utilisation des clés
```bash
# Via header Authorization
curl -H "Authorization: Bearer YOUR_API_KEY" \
  -X POST http://127.0.0.1:3001/api/call \
  -d '{"tool":"system_command","arguments":{"command":"whoami"}}'

# Via header x-api-key
curl -H "x-api-key: YOUR_API_KEY" \
  -X POST http://127.0.0.1:3001/api/call \
  -d '{"tool":"system_command","arguments":{"command":"whoami"}}'
```

### 2. Rate Limiting

- **Limite par défaut** : 60 requêtes/minute par IP
- **Fenêtre glissante** : 1 minute
- **Réponse** : HTTP 429 si dépassé

### 3. Validation des commandes

#### Commandes bloquées automatiquement
```bash
# Commandes de destruction
rm -rf, mkfs, dd if=

# Élévation de privilèges  
sudo su, su root, passwd

# Modification utilisateurs
useradd, userdel, usermod

# Services système
systemctl, service, crontab

# Réseau/transfert
wget, curl, ssh, scp, rsync

# Pare-feu
iptables, ufw
```

#### Chemins sensibles protégés
```bash
# Lecture/écriture interdites
/etc/passwd, /etc/shadow, /root/
~/.ssh/, /var/log/, /proc/, /sys/, /dev/
```

### 4. Logging de sécurité

Tous les événements sont loggés dans `logs/security.log` :

```bash
# Consulter les logs récents
node scripts/manage-keys.js logs

# Surveiller en temps réel
tail -f logs/security.log
```

Types d'événements loggés :
- `UNAUTHORIZED_ACCESS` - Tentative d'accès sans auth
- `RATE_LIMIT_EXCEEDED` - Dépassement de limite
- `DANGEROUS_COMMAND` - Commande bloquée
- `SYSTEM_PATH_ACCESS` - Accès à un chemin sensible
- `API_KEY_REVOKED` - Révocation de clé

## 🔧 Configuration de sécurité

### Configuration basique
```bash
# Sécurité standard
node src/index.js --port=3001 --host=127.0.0.1

# Avec commandes autorisées uniquement
node src/index.js --allowed-commands=ls,pwd,cat,echo
```

### Configuration avancée

Créer un fichier `security-config.json` :

```json
{
  "maxRequestsPerMinute": 30,
  "allowedCommands": ["ls", "pwd", "cat", "echo", "claude-code"],
  "blockedPaths": [
    "/etc/",
    "/root/",
    "/var/log/",
    "/home/*/.ssh/"
  ],
  "logFile": "./logs/security.log"
}
```

### Variables d'environnement
```bash
export CLAUDE_MCP_API_KEY="your-secret-key"
export CLAUDE_MCP_RATE_LIMIT="30"
export CLAUDE_MCP_HOST="127.0.0.1"
```

## 🏰 Déploiement sécurisé

### 1. Isolation par utilisateur
```bash
# Créer un utilisateur dédié
sudo useradd -r -s /bin/false claude-mcp
sudo chown -R claude-mcp:claude-mcp /path/to/os-mcp

# Exécuter avec l'utilisateur limité
sudo -u claude-mcp node src/index.js
```

### 2. Restrictions réseau
```bash
# Firewall - autoriser seulement local
sudo ufw allow from 127.0.0.1 to any port 3001
sudo ufw deny 3001

# Bind seulement sur localhost
node src/index.js --host=127.0.0.1
```

### 3. Permissions de fichiers
```bash
# Permissions restrictives
chmod 700 src/
chmod 600 src/*.js
chmod 600 api-keys.json
chmod 600 logs/security.log
```

### 4. Containerisation Docker

```dockerfile
FROM node:18-alpine

RUN adduser -D -s /bin/sh claude-mcp
WORKDIR /app
COPY --chown=claude-mcp:claude-mcp . .

USER claude-mcp
EXPOSE 3001

CMD ["node", "src/index.js", "--host=0.0.0.0"]
```

### 5. Proxy inverse sécurisé

```nginx
server {
    listen 443 ssl;
    server_name claude-mcp.local;
    
    # SSL configuration
    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    
    # Rate limiting
    limit_req_zone $binary_remote_addr zone=api:10m rate=1r/s;
    
    location /api/ {
        limit_req zone=api burst=5;
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header X-Forwarded-For $remote_addr;
    }
    
    # Bloquer /admin sauf IP spécifiques
    location /admin {
        allow 192.168.1.100;
        deny all;
        proxy_pass http://127.0.0.1:3001;
    }
}
```

## 🕵️ Monitoring et alertes

### 1. Script de monitoring
```bash
#!/bin/bash
# monitor-security.sh

SECURITY_LOG="./logs/security.log"
ALERT_EMAIL="admin@example.com"

# Surveiller les événements critiques
tail -f "$SECURITY_LOG" | while read line; do
    if echo "$line" | jq -r '.severity' | grep -q "HIGH"; then
        echo "ALERTE SÉCURITÉ: $line" | mail -s "Claude MCP Security Alert" "$ALERT_EMAIL"
    fi
done
```

### 2. Intégration avec outils monitoring
```bash
# Exporter vers Prometheus/Grafana
curl http://127.0.0.1:3001/metrics

# Intégration Slack
webhook_url="https://hooks.slack.com/services/..."
curl -X POST -H 'Content-type: application/json' \
  --data '{"text":"Sécurité MCP: Accès non autorisé détecté"}' \
  "$webhook_url"
```

## 🚨 Procédures d'incident

### En cas de compromission suspectée

1. **Arrêt immédiat**
   ```bash
   # Arrêter le serveur
   pkill -f "node src/index.js"
   
   # Bloquer le port
   sudo iptables -A INPUT -p tcp --dport 3001 -j DROP
   ```

2. **Investigation**
   ```bash
   # Analyser les logs
   grep "HIGH\|UNAUTHORIZED" logs/security.log
   
   # Vérifier les connexions
   netstat -an | grep 3001
   
   # Examiner les processus
   ps aux | grep claude
   ```

3. **Nettoyage**
   ```bash
   # Révoquer toutes les clés API
   rm api-keys.json
   
   # Régénérer les clés
   node scripts/manage-keys.js generate
   
   # Nettoyer les logs sensibles
   > logs/security.log
   ```

## ✅ Checklist de sécurité

### Avant déploiement
- [ ] Authentification activée
- [ ] Clés API générées et sécurisées
- [ ] Rate limiting configuré
- [ ] Commandes dangereuses bloquées
- [ ] Chemins sensibles protégés
- [ ] Logging activé
- [ ] Utilisateur dédié créé
- [ ] Permissions fichiers restrictives
- [ ] Réseau isolé (localhost uniquement)
- [ ] Monitoring configuré

### Maintenance régulière
- [ ] Rotation des clés API (mensuel)
- [ ] Révision des logs de sécurité
- [ ] Mise à jour des dépendances
- [ ] Test des procédures d'incident
- [ ] Audit des permissions
- [ ] Vérification des alertes

## 📞 Support sécurité

En cas de problème de sécurité :

1. **Issues GitHub** : Problèmes non critiques
2. **Email sécurisé** : security@example.com
3. **Divulgation responsable** : Suivre le processus de divulgation

---

**⚠️ RAPPEL IMPORTANT ⚠️**

Ce serveur peut exécuter des commandes système arbitraires. Une mauvaise configuration peut compromettre entièrement votre système. **Utilisez uniquement dans des environnements de confiance avec une sécurisation appropriée.**