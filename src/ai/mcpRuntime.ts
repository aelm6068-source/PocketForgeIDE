// src/ai/mcpRuntime.ts
// ربط مخزن MCP بالتخزين الحقيقي (AsyncStorage للقايمة، SecureStore للتوكن) + hook للواجهة.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { createMcpStore, type McpServer, type Secrets } from './mcpStore';

// مفاتيح SecureStore مينفعش فيها ":" فبنستخدم "_"
const secrets: Secrets = {
  get: async (id) => (await SecureStore.getItemAsync(`pocketforge_mcp_token_${id}`)) ?? '',
  set: (id, token) => SecureStore.setItemAsync(`pocketforge_mcp_token_${id}`, token),
  del: (id) => SecureStore.deleteItemAsync(`pocketforge_mcp_token_${id}`),
};

export const mcpStore = createMcpStore(AsyncStorage, secrets);
void mcpStore.load();

export const mcpDeps = { fetchFn: fetch as typeof fetch };

export function useMcpServers(): McpServer[] {
  return useSyncExternalStore(mcpStore.subscribe, mcpStore.get, mcpStore.get);
}
