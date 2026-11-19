import type { PageResult, Result } from '#/types/web';

import { defHttp, requestClient } from '#/api/request';

/**
 * AI 助手 API
 */
export const AiApi = {
  /**
   * 当前开关与配置状态(布局层据此决定入口显隐)
   */
  status(): Promise<Result<AiAvailabilityStatus>> {
    return defHttp.get({ url: '/admin/ai/status' });
  },
  /**
   * 同步对话(SSE 不可用时的兜底)
   *
   * @param message 用户消息
   * @param sessionId 会话 id, 为空时后端自动创建新会话
   */
  chat(message: string, sessionId?: string): Promise<Result<AiChatResult>> {
    return defHttp.post({ url: '/admin/ai/chat', data: { message, sessionId } });
  },
  /**
   * 流式对话(SSE)
   *
   * 底层回调的是原始文本块, 由调用方按 SSE 协议自行分帧解析;
   * 首个事件的 event 为 meta, data 为 JSON(含 sessionId)。
   */
  chatStream(message: string, options: AiChatStreamOptions = {}): Promise<void> {
    return requestClient.postSSE(
      '/admin/ai/chat/stream',
      { message, sessionId: options.sessionId },
      {
        // 底层 SSE 模块不会带 axios 默认头, 需显式声明 JSON 请求体
        headers: { 'Content-Type': 'application/json' },
        signal: options.signal,
        onMessage: options.onMessage,
        onEnd: options.onEnd,
      },
    );
  },
  /**
   * 重新生成(同步兜底): 重跑当前会话最后一条用户消息
   */
  regenerate(sessionId: string): Promise<Result<AiChatResult>> {
    return defHttp.post({ url: '/admin/ai/chat/regenerate', data: { sessionId } });
  },
  /**
   * 重新生成(SSE)
   */
  regenerateStream(sessionId: string, options: AiChatStreamOptions = {}): Promise<void> {
    return requestClient.postSSE(
      '/admin/ai/chat/regenerate/stream',
      { sessionId },
      {
        headers: { 'Content-Type': 'application/json' },
        signal: options.signal,
        onMessage: options.onMessage,
        onEnd: options.onEnd,
      },
    );
  },
  /**
   * 当前用户会话分页
   */
  sessionPage(
    params: {
      /** 当前页 */
      current?: number;
      /** 每页条数 */
      size?: number;
    } = {},
  ): Promise<Result<PageResult<AiChatSession>>> {
    return defHttp.get({ url: '/admin/ai/session/page', params });
  },
  /**
   * 会话消息明细(按对话时序正序)
   */
  sessionMessages(sessionId: string): Promise<Result<AiChatMessage[]>> {
    return defHttp.get({ url: '/admin/ai/session/messages', params: { sessionId } });
  },
  /**
   * 重命名会话
   */
  renameSession(sessionId: string, title: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/ai/session/rename', data: { sessionId, title } });
  },
  /**
   * 删除会话(会话及其全部消息)
   */
  deleteSession(sessionId: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/ai/session/delete', data: { sessionId } });
  },
};

/**
 * AI 助手可用状态
 */
export interface AiAvailabilityStatus {
  /** 是否启用(总开关) */
  enabled: boolean;
  /** 配置是否完整(端点/密钥/模型) */
  configured: boolean;
}

/**
 * AI 会话
 */
export interface AiChatSession {
  /** 会话 id */
  id: string;
  /** 会话标题 */
  title: string;
  /** 消息数量 */
  messageCount: number;
  /** 最后消息时间 */
  lastMessageTime?: string;
  /** 创建时间 */
  createTime?: string;
}

/**
 * AI 消息
 */
export interface AiChatMessage {
  /** 消息 id */
  id: string;
  /** 角色: user-用户 / assistant-AI 助手 */
  role: 'assistant' | 'user';
  /** 消息内容(助手消息为 Markdown) */
  content: string;
  /** 思考过程(仅助手消息可能返回, 由配置开关控制) */
  reasoning?: string;
  /** 创建时间 */
  createTime?: string;
}

/**
 * 对话回答结果
 */
export interface AiChatResult {
  /** 会话 id(新会话时由后端创建) */
  sessionId: string;
  /** 回答内容(Markdown) */
  content: string;
  /** 思考过程(开启展示且模型返回时才有值) */
  reasoning?: string;
}

/**
 * 流式对话选项
 */
export interface AiChatStreamOptions {
  /** 会话 id(为空时后端自动创建新会话) */
  sessionId?: string;
  /** 原始文本块回调(按 SSE 协议自行缓冲解析) */
  onMessage?: (chunk: string) => void;
  /** 流结束回调 */
  onEnd?: () => void;
  /** 中止控制器(停止按钮使用) */
  signal?: AbortSignal;
}
