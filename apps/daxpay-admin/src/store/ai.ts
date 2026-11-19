import { computed, ref } from 'vue';

import { defineStore } from 'pinia';

import { AiApi } from '#/api/ai/ai-api';

/**
 * AI 助手可用状态 store
 *
 * 总开关与配置完整性共同决定入口显隐: 布局层初始化时拉取,
 * AI 配置保存后由配置表单刷新, 避免开关变更后需手动刷新页面。
 */
export const useAiStore = defineStore('ai', () => {
  /** 是否启用(总开关) */
  const enabled = ref(false);

  /** 配置是否完整(端点/密钥/模型) */
  const configured = ref(false);

  /** 是否可显示 AI 助手入口(启用且配置完整) */
  const available = computed(() => enabled.value && configured.value);

  /**
   * 拉取开关与配置状态(失败按不可用处理, 避免入口误显)
   */
  async function loadStatus() {
    try {
      const { data } = await AiApi.status();
      enabled.value = Boolean(data?.enabled);
      configured.value = Boolean(data?.configured);
    } catch {
      enabled.value = false;
      configured.value = false;
    }
  }

  return { enabled, configured, available, loadStatus };
});
