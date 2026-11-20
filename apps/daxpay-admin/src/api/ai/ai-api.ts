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
   * 自维护 `data:` 分帧并按事件类型分发回调:
   * meta(会话 id)/ reasoning(思考过程)/ tool(工具执行过程)/ error(失败提示)/ 默认(正文增量);
   * 传输层 postSSE 只回调原始文本块, 分帧逻辑收敛在本模块。
   */
  chatStream(message: string, options: AiChatStreamOptions = {}): Promise<void> {
    return streamSse('/admin/ai/chat/stream', { message, sessionId: options.sessionId }, options);
  },
  /**
   * 重新生成(同步兜底): 重跑当前会话最后一条用户消息
   */
  regenerate(sessionId: string): Promise<Result<AiChatResult>> {
    return defHttp.post({ url: '/admin/ai/chat/regenerate', data: { sessionId } });
  },
  /**
   * 重新生成(SSE), 事件分发同 chatStream
   */
  regenerateStream(sessionId: string, options: AiChatStreamOptions = {}): Promise<void> {
    return streamSse('/admin/ai/chat/regenerate/stream', { sessionId }, options);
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
 * 工具执行事件(SSE `event:tool` 的 data)
 */
export interface AiToolEvent {
  /** 工具方法名(如 queryPayTrade) */
  toolName: string;
  /** 执行阶段: start-开始执行 / end-执行结束 */
  phase: 'end' | 'start';
  /** 执行耗时毫秒(start 阶段无值; 后端 Long 按项目惯例序列化为字符串) */
  costMs?: number | string;
  /** 是否成功(start 阶段无值) */
  success?: boolean;
}

/**
 * 流式对话选项(按 SSE 事件类型分发)
 */
export interface AiChatStreamOptions {
  /** 会话 id(为空时后端自动创建新会话) */
  sessionId?: string;
  /** 正文增量回调(默认事件 data) */
  onMessage?: (chunk: string) => void;
  /** meta 事件回调: 后端下发本次会话 id */
  onMeta?: (sessionId: string) => void;
  /** reasoning 事件回调: 思考过程(整体一次下发) */
  onReasoning?: (text: string) => void;
  /** tool 事件回调: 工具执行过程(start/end 成对) */
  onTool?: (event: AiToolEvent) => void;
  /** error 事件回调: 失败提示文本 */
  onError?: (text: string) => void;
  /** 流结束回调 */
  onEnd?: () => void;
  /** 中止控制器(停止按钮使用) */
  signal?: AbortSignal;
}

/**
 * 执行一次 SSE 请求并按事件类型分发
 *
 * 传输层只回调原始文本块, 此处按 SSE 协议自行缓冲切行分帧:
 * 空行结束一个事件, `event:` 行为事件名, `data:` 行为数据(多行 data 以 \n 拼接)。
 */
async function streamSse(url: string, data: Record<string, unknown>, options: AiChatStreamOptions): Promise<void> {
  // SSE 行缓冲与当前事件的名称/数据行
  let lineBuffer = '';
  let eventName = '';
  let dataLines: string[] = [];

  /**
   * 解析并派发一个完整的 SSE 事件
   */
  function dispatchSseEvent() {
    if (dataLines.length === 0) {
      eventName = '';
      return;
    }
    const payload = dataLines.join('\n');
    const name = eventName;
    eventName = '';
    dataLines = [];
    if (name === 'meta') {
      // 会话事件: 后端在首个事件下发本次会话 id
      try {
        const meta = JSON.parse(payload) as { sessionId?: number | string };
        if (meta.sessionId) {
          options.onMeta?.(String(meta.sessionId));
        }
      } catch {
        // meta 解析失败不影响对话主流程
      }
      return;
    }
    if (name === 'reasoning') {
      // 思考过程事件: 整体一次下发
      options.onReasoning?.(payload);
      return;
    }
    if (name === 'tool') {
      // 工具执行事件: data 为 AiToolEvent JSON
      try {
        options.onTool?.(JSON.parse(payload) as AiToolEvent);
      } catch {
        // tool 事件解析失败不影响对话主流程
      }
      return;
    }
    if (name === 'error') {
      // 错误事件: 下发失败提示文本
      options.onError?.(payload);
      return;
    }
    // 默认事件: 正文增量
    options.onMessage?.(payload);
  }

  /**
   * 处理一行 SSE 文本(field: value)
   */
  function handleSseLine(line: string) {
    // 空行表示一个事件结束
    if (!line) {
      dispatchSseEvent();
      return;
    }
    // 冒号开头为注释行, 直接忽略
    if (line.startsWith(':')) {
      return;
    }
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    // 标准 SSE: 冒号后允许一个空格
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    if (field === 'event') {
      eventName = value;
    } else if (field === 'data') {
      dataLines.push(value);
    }
  }

  await requestClient.postSSE(url, data, {
    // 底层 SSE 模块不会带 axios 默认头, 需显式声明 JSON 请求体
    headers: { 'Content-Type': 'application/json' },
    signal: options.signal,
    onMessage: (chunk: string) => {
      lineBuffer += chunk;
      let index = lineBuffer.indexOf('\n');
      while (index >= 0) {
        let line = lineBuffer.slice(0, index);
        lineBuffer = lineBuffer.slice(index + 1);
        // 兼容 CRLF 换行
        if (line.endsWith('\r')) {
          line = line.slice(0, -1);
        }
        handleSseLine(line);
        index = lineBuffer.indexOf('\n');
      }
    },
  });
  // 服务端可能未以空行收尾, 流结束时派发残留内容
  if (lineBuffer) {
    const line = lineBuffer.endsWith('\r') ? lineBuffer.slice(0, -1) : lineBuffer;
    lineBuffer = '';
    handleSseLine(line);
  }
  dispatchSseEvent();
  options.onEnd?.();
}
