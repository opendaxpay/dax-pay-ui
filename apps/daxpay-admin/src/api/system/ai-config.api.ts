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
  /** 服务端点 */
  baseUrl?: string;
  /** 访问密钥(查询返回掩码值, 提交空串表示保持原值) */
  apiKey?: string;
  /** 模型名称 */
  model?: string;
  /** 采样温度(0~2, 留空按 0.7 处理) */
  temperature?: number;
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
