#!/usr/bin/env node

import { SecurityManager } from '../src/security.js';
import { readFileSync } from 'fs';

const security = new SecurityManager();

const command = process.argv[2];

switch (command) {
  case 'generate':
    const newKey = await security.createDefaultApiKey();
    console.log(`Nouvelle clé API: ${newKey}`);
    console.log('IMPORTANT: Sauvegardez cette clé, elle ne sera plus affichée');
    break;
    
  case 'list':
    await security.loadApiKeys();
    const keys = Array.from(security.apiKeys);
    console.log(`${keys.length} clés API actives:`);
    keys.forEach((key, index) => {
      console.log(`${index + 1}. ${key.substring(0, 8)}...`);
    });
    break;
    
  case 'revoke':
    const keyToRevoke = process.argv[3];
    if (!keyToRevoke) {
      console.error('Usage: node manage-keys.js revoke <key>');
      process.exit(1);
    }
    await security.loadApiKeys();
    await security.revokeApiKey(keyToRevoke);
    console.log('Clé révoquée avec succès');
    break;
    
  case 'test':
    const testKey = process.argv[3];
    if (!testKey) {
      console.error('Usage: node manage-keys.js test <key>');
      process.exit(1);
    }
    await security.loadApiKeys();
    const isValid = security.apiKeys.has(testKey);
    console.log(`Clé ${testKey.substring(0, 8)}... est ${isValid ? 'valide' : 'invalide'}`);
    break;
    
  case 'logs':
    try {
      const logs = readFileSync('./logs/security.log', 'utf-8');
      const lines = logs.trim().split('\n').slice(-20); // 20 dernières lignes
      console.log('20 derniers événements de sécurité:');
      lines.forEach(line => {
        if (line) {
          const event = JSON.parse(line);
          console.log(`[${event.timestamp}] ${event.event} (${event.severity}) - ${JSON.stringify(event.details)}`);
        }
      });
    } catch (error) {
      console.log('Aucun log de sécurité trouvé');
    }
    break;
    
  default:
    console.log(`
Usage: node manage-keys.js <command>

Commandes disponibles:
  generate     - Générer une nouvelle clé API
  list         - Lister les clés API actives (masquées)
  revoke <key> - Révoquer une clé API
  test <key>   - Tester la validité d'une clé
  logs         - Afficher les derniers logs de sécurité

Exemples:
  node manage-keys.js generate
  node manage-keys.js list
  node manage-keys.js revoke abc123...
  node manage-keys.js test abc123def456...
  node manage-keys.js logs
`);
}