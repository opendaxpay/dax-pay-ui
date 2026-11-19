<script lang="ts" setup>
  import { computed, nextTick, onUnmounted, ref, watch } from 'vue';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';

  import { MdPreview } from 'md-editor-v3';

  import { AiApi } from '#/api/ai/ai-api';

  import 'md-editor-v3/lib/style.css';
  import 'md-editor-v3/lib/preview.css';

  /** 对话消息 */
  interface ChatMessage {
    /** 角色: user-用户 / assistant-AI 助手 */
    role: 'assistant' | 'user';
    /** 消息内容(助手消息为 Markdown) */
    content: string;
  }

  /** 组件属性: open 抽屉开关 */
  interface Props {
    open: boolean;
  }

  const props = defineProps<Props>();

  const emit = defineEmits<{ 'update:open': [value: boolean] }>();

  // 对话消息列表
  const messages = ref<ChatMessage[]>([]);
  // 输入内容
  const inputText = ref('');
  // 是否正在流式接收
  const streaming = ref(false);
  // 消息区滚动容器
  const messageListRef = ref<HTMLElement>();

  // 示例问题(点击填入输入框)
  const exampleQuestions = computed(() => [
    $t('components.ai-assistant.example1'),
    $t('components.ai-assistant.example2'),
    $t('components.ai-assistant.example3'),
  ]);

  // 流式中止控制器
  let abortController: AbortController | null = null;
  // 接收内容缓冲(50ms 节流刷新到界面)
  let pendingText = '';
  // 节流刷新定时器
  let flushTimer: null | ReturnType<typeof setTimeout> = null;
  // 本轮是否已收到任何内容(SSE 完全失败时决定是否回退同步接口)
  let receivedAny = false;
  // SSE 行缓冲
  let lineBuffer = '';
  // 当前 SSE 事件名
  let eventName = '';
  // 当前 SSE 事件的 data 行
  let dataLines: string[] = [];

  // 打开抽屉时滚动到最新消息
  watch(
    () => props.open,
    (val) => {
      if (val) {
        scrollToBottom();
      }
    },
  );

  // 布局销毁时中止未完成的流式请求
  onUnmounted(() => {
    abortController?.abort();
    abortController = null;
  });

  /**
   * 滚动消息区到底部
   */
  async function scrollToBottom() {
    await nextTick();
    const el = messageListRef.value;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }

  /**
   * 把缓冲的流式文本刷新到当前助手消息
   */
  function flushPending() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!pendingText) {
      return;
    }
    const last = messages.value[messages.value.length - 1];
    if (last && last.role === 'assistant') {
      last.content += pendingText;
      scrollToBottom();
    }
    pendingText = '';
  }

  /**
   * 安排一次节流刷新(50ms 合并一次文本增量)
   */
  function scheduleFlush() {
    if (flushTimer) {
      return;
    }
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushPending();
    }, 50);
  }

  /**
   * 追加流式文本到缓冲区
   */
  function appendStreamText(text: string) {
    if (!text) {
      return;
    }
    receivedAny = true;
    pendingText += text;
    scheduleFlush();
  }

  /**
   * 解析并派发一个完整的 SSE 事件
   */
  function dispatchSseEvent() {
    if (dataLines.length === 0) {
      eventName = '';
      return;
    }
    const data = dataLines.join('\n');
    const name = eventName;
    eventName = '';
    dataLines = [];
    // 错误事件: 追加错误消息并结束本轮流式接收
    if (name === 'error') {
      appendStreamText(data || $t('components.ai-assistant.error'));
      flushPending();
      handleStop();
      return;
    }
    appendStreamText(data);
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

  /**
   * 处理一段原始文本块(自行按 SSE 协议切行分帧)
   */
  function handleSseChunk(chunk: string) {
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
  }

  /**
   * 流结束时派发残留内容(末行可能没有换行符与空行分帧)
   */
  function dispatchRemaining() {
    if (lineBuffer) {
      const line = lineBuffer.endsWith('\r') ? lineBuffer.slice(0, -1) : lineBuffer;
      lineBuffer = '';
      handleSseLine(line);
    }
    dispatchSseEvent();
  }

  /**
   * 重置本轮流式接收的缓冲状态
   */
  function resetStreamState() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pendingText = '';
    receivedAny = false;
    lineBuffer = '';
    eventName = '';
    dataLines = [];
  }

  /**
   * 同步兜底时整体设置助手消息内容
   */
  function setAssistantText(text: string) {
    const last = messages.value[messages.value.length - 1];
    if (last && last.role === 'assistant') {
      last.content = text;
      scrollToBottom();
    }
  }

  /**
   * 结束本轮对话(用户停止 / 错误事件共用)
   */
  function handleStop() {
    flushPending();
    streaming.value = false;
    const controller = abortController;
    abortController = null;
    controller?.abort();
  }

  /**
   * 发送消息并发起流式请求
   */
  async function handleSend(text?: string) {
    if (streaming.value) {
      return;
    }
    const question = (text ?? inputText.value).trim();
    if (!question) {
      return;
    }
    inputText.value = '';
    messages.value.push({ content: question, role: 'user' }, { content: '', role: 'assistant' });
    streaming.value = true;
    resetStreamState();
    scrollToBottom();

    const controller = new AbortController();
    abortController = controller;
    try {
      await AiApi.chatStream(question, {
        signal: controller.signal,
        onMessage: handleSseChunk,
        onEnd: () => {
          // 流正常结束: 冲刷残留文本
          flushPending();
          streaming.value = false;
        },
      });
      // 服务端可能未以空行收尾, 收尾时派发残留事件
      dispatchRemaining();
    } catch {
      // 用户主动停止: 保留已接收内容
      if (!controller.signal.aborted) {
        flushPending();
        if (receivedAny) {
          // 已收到部分内容时只在末尾追加错误提示
          setAssistantText(
            `${messages.value[messages.value.length - 1]?.content ?? ''}\n\n${$t('components.ai-assistant.error')}`,
          );
        } else {
          // SSE 完全不可用时回退同步接口一次
          try {
            const { data } = await AiApi.chat(question);
            setAssistantText(data ?? '');
          } catch {
            setAssistantText($t('components.ai-assistant.error'));
          }
        }
      }
    } finally {
      flushPending();
      streaming.value = false;
      if (abortController === controller) {
        abortController = null;
      }
      // 清理没有内容的助手气泡(停止于首个增量前)
      const last = messages.value[messages.value.length - 1];
      if (last && last.role === 'assistant' && !last.content) {
        messages.value.pop();
      }
      resetStreamState();
    }
  }

  /**
   * 输入框按键: Enter 发送, Shift+Enter 换行
   */
  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      handleSend();
    }
  }

  /**
   * 点击示例问题填入输入框
   */
  function handleExample(question: string) {
    inputText.value = question;
  }

  /**
   * 清空对话(流式中先停止)
   */
  function handleClear() {
    if (streaming.value) {
      handleStop();
    }
    messages.value = [];
    inputText.value = '';
  }
</script>

<template>
  <a-drawer
    :open="open"
    placement="right"
    :default-size="440"
    :title="$t('components.ai-assistant.title')"
    :styles="{ body: { padding: '12px 16px', overflow: 'hidden' }, header: { paddingInline: '16px' } }"
    @close="emit('update:open', false)"
  >
    <!-- 抽屉内容: 头部清空入口 + 消息区 + 输入区 -->
    <!-- 国际化：抽屉标题为「AI 助手」 -->
    <template #extra>
      <a-button type="link" size="small" :disabled="messages.length === 0 && !streaming" @click="handleClear()">
        <!-- 国际化：清空对话 -->
        {{ $t('components.ai-assistant.clear') }}
      </a-button>
    </template>
    <div class="ai-drawer">
      <!-- 消息区 -->
      <div ref="messageListRef" class="ai-messages">
        <!-- 空态引导: 说明文案 + 可点击的示例问题 -->
        <div v-if="messages.length === 0" class="ai-empty">
          <IconifyIcon icon="ant-design:robot-outlined" class="ai-empty__icon" />
          <!-- 国际化：空态引导文案 -->
          <div class="ai-empty__hint">{{ $t('components.ai-assistant.emptyHint') }}</div>
          <div class="ai-empty__examples">
            <!-- 国际化：示例问题 -->
            <a-tag
              v-for="question in exampleQuestions"
              :key="question"
              class="ai-example"
              @click="handleExample(question)"
            >
              {{ question }}
            </a-tag>
          </div>
        </div>
        <div v-for="(item, index) in messages" :key="index" class="ai-message" :class="`ai-message--${item.role}`">
          <div class="ai-bubble">
            <template v-if="item.role === 'assistant'">
              <MdPreview v-if="item.content" :model-value="item.content" />
              <a-spin v-else-if="streaming && index === messages.length - 1" size="small" />
            </template>
            <template v-else>{{ item.content }}</template>
          </div>
        </div>
      </div>
      <!-- 输入区: Enter 发送, Shift+Enter 换行 -->
      <div class="ai-input">
        <!-- 国际化：输入框占位（Enter 发送 / Shift+Enter 换行提示） -->
        <a-textarea
          v-model:value="inputText"
          :auto-size="{ minRows: 2, maxRows: 5 }"
          :placeholder="$t('components.ai-assistant.placeholder')"
          @keydown="handleKeydown"
        />
        <div class="ai-input__actions">
          <!-- 流式期间展示停止按钮 -->
          <!-- 国际化：停止 -->
          <a-button v-if="streaming" danger @click="handleStop()">
            {{ $t('components.ai-assistant.stop') }}
          </a-button>
          <!-- 国际化：发送 -->
          <a-button v-else type="primary" :disabled="!inputText.trim()" @click="handleSend()">
            {{ $t('components.ai-assistant.send') }}
          </a-button>
        </div>
      </div>
    </div>
  </a-drawer>
</template>

<style scoped>
  /* 抽屉内容: 纵向填满, 仅消息区滚动 */
  .ai-drawer {
    display: flex;
    flex-direction: column;
    gap: 12px;
    height: 100%;
  }

  .ai-messages {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding-right: 4px;
    overflow-y: auto;
  }

  /* 空态: 居中引导 + 示例问题 */
  .ai-empty {
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
    justify-content: center;
    height: 100%;
    padding: 24px 8px;
    text-align: center;
  }

  .ai-empty__icon {
    font-size: 40px;
    color: hsl(var(--primary));
  }

  .ai-empty__hint {
    font-size: 14px;
    line-height: 1.6;
    color: hsl(var(--muted-foreground));
  }

  .ai-empty__examples {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
  }

  .ai-example {
    margin-inline-end: 0;
    cursor: pointer;
  }

  /* 消息行: 用户靠右, 助手靠左 */
  .ai-message {
    display: flex;
  }

  .ai-message--user {
    justify-content: flex-end;
  }

  .ai-message--assistant {
    justify-content: flex-start;
  }

  .ai-bubble {
    max-width: 85%;
    padding: 8px 12px;
    font-size: 14px;
    line-height: 1.6;
    overflow-wrap: break-word;
    border-radius: 12px;
  }

  .ai-message--user .ai-bubble {
    color: #fff;
    white-space: pre-wrap;
    background: hsl(var(--primary));
  }

  .ai-message--assistant .ai-bubble {
    max-width: 100%;
    color: hsl(var(--foreground));
    background: hsl(var(--muted));
  }

  /* 输入区: 输入框与操作按钮纵向排列 */
  .ai-input {
    display: flex;
    flex-shrink: 0;
    flex-direction: column;
    gap: 8px;
  }

  .ai-input__actions {
    display: flex;
    justify-content: flex-end;
  }
</style>
