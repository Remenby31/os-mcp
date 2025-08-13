#!/usr/bin/env node

import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

export class SecurityManager {
  constructor(config = {}) {
    this.config = {
      apiKeyLength: 32,
      ...config
    };
    
    this.apiKeys = new Set();
    this.loadApiKeys();
  }

  // Génération et gestion des API Keys
  generateApiKey() {
    return crypto.randomBytes(this.config.apiKeyLength).toString('hex');
  }

  async loadApiKeys() {
    try {
      const keysFile = path.join(process.cwd(), 'api-keys.json');
      const data = await fs.readFile(keysFile, 'utf-8');
      const keys = JSON.parse(data);
      keys.forEach(key => this.apiKeys.add(key));
      console.error(`Chargé ${this.apiKeys.size} clés API`);
    } catch (error) {
      console.error('Aucun fichier de clés API trouvé, génération d\'une nouvelle clé...');
      await this.createDefaultApiKey();
    }
  }

  async createDefaultApiKey() {
    const newKey = this.generateApiKey();
    this.apiKeys.add(newKey);
    await this.saveApiKeys();
    console.error(`Nouvelle clé API générée: ${newKey}`);
    console.error('IMPORTANT: Sauvegardez cette clé, elle ne sera plus affichée');
    return newKey;
  }

  async saveApiKeys() {
    const keysFile = path.join(process.cwd(), 'api-keys.json');
    const keys = Array.from(this.apiKeys);
    await fs.writeFile(keysFile, JSON.stringify(keys, null, 2));
  }

  async addApiKey(key = null) {
    const apiKey = key || this.generateApiKey();
    this.apiKeys.add(apiKey);
    await this.saveApiKeys();
    return apiKey;
  }

  async revokeApiKey(key) {
    this.apiKeys.delete(key);
    await this.saveApiKeys();
  }

  // Authentification simple
  authenticate(request) {
    const authHeader = request.headers['authorization'];
    const apiKey = request.headers['x-api-key'];
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      return this.apiKeys.has(token);
    }
    
    if (apiKey) {
      return this.apiKeys.has(apiKey);
    }
    
    return false;
  }
}