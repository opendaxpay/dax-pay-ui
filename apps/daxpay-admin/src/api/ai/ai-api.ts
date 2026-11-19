import type { Result } from '#/types/web';

import { defHttp, requestClient } from '#/api/request';

/**
 * AI 助手 API
 */
export const AiApi = {
  /**
   * 同步对话(SSE 不可用时的兜底)
   */
  chat(message: string): Promise<Result<string>> {
    return defHttp.post({ url: '/admin/ai/chat', data: { message } });
  },
  /**
   * 流式对话(SSE)
   *
   * 底层回调的是原始文本块, 由调用方按 SSE 协议自行分帧解析。
   */
  chatStream(message: string, options: AiChatStreamOptions = {}): Promise<void> {
    return requestClient.postSSE(
      '/admin/ai/chat/stream',
      { message },
      {
        // 底层 SSE 模块不会带 axios 默认头, 需显式声明 JSON 请求体
        headers: { 'Content-Type': 'application/json' },
        signal: options.signal,
        onMessage: options.onMessage,
        onEnd: options.onEnd,
      },
    );
  },
};

/**
 * 流式对话选项
 */
export interface AiChatStreamOptions {
  /** 原始文本块回调(按 SSE 协议自行缓冲解析) */
  onMessage?: (chunk: string) => void;
  /** 流结束回调 */
  onEnd?: () => void;
  /** 中止控制器(停止按钮使用) */
  signal?: AbortSignal;
}
