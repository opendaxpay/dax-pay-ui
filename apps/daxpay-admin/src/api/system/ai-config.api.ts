import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * AI 配置 API
 */
export const AiConfigApi = {
  /**
   * 获取 AI 配置
   */
  get(): Promise<Result<AiConfig>> {
    return defHttp.get({ url: '/platform/config/ai/get' });
  },
  /**
   * 更新 AI 配置
   */
  update(data: AiConfig): Promise<Result<void>> {
    return defHttp.post({ url: '/platform/config/ai/update', data });
  },
  /**
   * 测试 AI 服务连通性
   */
  check(data?: AiConfig): Promise<Result<AiCheckResult>> {
    return defHttp.post({ url: '/platform/config/ai/check', data });
  },
};

/**
 * AI 配置
 */
export interface AiConfig {
  /** 是否启用 AI 助手(总开关, 留空视为启用) */
  enabled?: boolean;
  /** 服务端点 */
  baseUrl?: string;
  /** 访问密钥(查询返回掩码值, 提交空串表示保持原值) */
  apiKey?: string;
  /** 模型名称 */
  model?: string;
  /** 采样温度(0~2, 留空按 0.7 处理) */
  temperature?: number;
  /** 核采样 top_p(0~1, 留空不下发) */
  topP?: number;
  /** 最大输出 token 数(留空不下发) */
  maxTokens?: number;
  /** 频率惩罚(-2~2, 留空不下发) */
  frequencyPenalty?: number;
  /** 存在惩罚(-2~2, 留空不下发) */
  presencePenalty?: number;
  /** 请求超时(毫秒, 留空按 60000) */
  timeoutMs?: number;
  /** 失败重试次数(留空按 2) */
  maxRetries?: number;
  /** 推理强度(minimal/low/medium/high, 留空不下发) */
  reasoningEffort?: string;
  /** 供应商私有请求参数(JSON 对象文本) */
  extraBody?: string;
  /** 是否展示思考过程 */
  showReasoning?: boolean;
}

/**
 * AI 连通性检查结果
 */
export interface AiCheckResult {
  /** 是否连通 */
  success?: boolean;
  /** 响应耗时(毫秒) */
  latency?: number;
  /** 检查结果说明 */
  message?: string;
}
