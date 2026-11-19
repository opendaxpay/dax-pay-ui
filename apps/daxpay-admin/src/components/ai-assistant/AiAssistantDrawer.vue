<script lang="ts" setup>
  import type {
    ActionsClickInfo,
    BubbleItemType,
    ConversationItemType,
    ItemType,
    PromptsClickInfo,
    PromptsItemType,
  } from '@antdv-next/x';
  import type { MenuProps } from 'antdv-next';

  import type { AiChatSession } from '#/api/ai/ai-api';

  import { computed, h, onUnmounted, ref, watch } from 'vue';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';

  import { Actions, BubbleList, Conversations, Prompts, Sender, Think, Welcome } from '@antdv-next/x';
  import { MdPreview } from 'md-editor-v3';

  import { AiApi } from '#/api/ai/ai-api';
  import { useMessage } from '#/hooks/useMessage';

  import 'md-editor-v3/lib/style.css';
  import 'md-editor-v3/lib/preview.css';

  /** 对话消息(本地展示用) */
  interface ChatMessage {
    /** 本地唯一键(服务端消息用 server-{id}) */
    key: string;
    /** 角色: user-用户 / assistant-AI 助手 */
    role: 'assistant' | 'user';
    /** 消息内容(助手消息为 Markdown) */
    content: string;
    /** 思考过程(仅助手消息可能有值, 需配置开启且模型返回) */
    reasoning?: string;
  }

  /** 组件属性: open 抽屉开关 */
  interface Props {
    open: boolean;
  }

  const props = defineProps<Props>();

  const emit = defineEmits<{ 'update:open': [value: boolean] }>();

  const { confirm, message } = useMessage();

  // 对话消息列表
  const messages = ref<ChatMessage[]>([]);
  // 输入内容
  const inputText = ref('');
  // 是否正在流式接收
  const streaming = ref(false);
  // 会话列表
  const sessions = ref<AiChatSession[]>([]);
  // 会话列表加载中
  const sessionsLoading = ref(false);
  // 当前会话 id(undefined 表示尚未落库的新对话)
  const activeSessionId = ref<string>();
  // 重命名弹窗
  const renameOpen = ref(false);
  const renameLoading = ref(false);
  const renameTitle = ref('');
  const renameSessionId = ref<string>();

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
  // 本地消息键自增种子
  let messageKeySeed = 0;

  // 示例问题(点击填入输入框)
  const exampleQuestions = computed(() => [
    $t('components.ai-assistant.example1'),
    $t('components.ai-assistant.example2'),
    $t('components.ai-assistant.example3'),
  ]);

  // 空态欢迎图标
  const welcomeIcon = h(IconifyIcon, {
    icon: 'ant-design:robot-outlined',
    class: 'ai-welcome__icon',
  });

  // 会话列表项
  const sessionItems = computed(() =>
    sessions.value.map((session) => ({
      key: session.id,
      label: session.title || $t('components.ai-assistant.untitled'),
      icon: h(IconifyIcon, { icon: 'ant-design:message-outlined' }),
    })),
  );

  // 示例问题项(X Prompts 点击通过 item-click 事件派发)
  const promptItems = computed<PromptsItemType[]>(() =>
    exampleQuestions.value.map((question, index) => ({
      key: `example-${index}`,
      label: question,
      icon: h(IconifyIcon, { icon: 'ant-design:bulb-outlined' }),
    })),
  );

  // 气泡消息项(角色沿用 X 的内置 ai/user)
  const bubbleItems = computed<BubbleItemType[]>(() =>
    messages.value.map((item, index) => ({
      key: item.key,
      role: item.role === 'user' ? 'user' : 'ai',
      content: item.content,
      // 助手消息为空且正在生成时展示加载态
      loading: item.role === 'assistant' && streaming.value && index === messages.value.length - 1 && !item.content,
      footer: item.role === 'assistant' ? renderAssistantActions(item) : undefined,
    })),
  );

  // 气泡角色的公共形态: 用户靠右, 助手靠左
  const bubbleRoleConfig = {
    user: { placement: 'end' as const, variant: 'filled' as const, shape: 'round' as const },
    ai: {
      placement: 'start' as const,
      variant: 'filled' as const,
      shape: 'round' as const,
      footerPlacement: 'outer-start' as const,
    },
  };

  // 打开抽屉时刷新会话列表
  watch(
    () => props.open,
    (val) => {
      if (val) {
        void loadSessions();
      }
    },
  );

  // 布局销毁时中止未完成的流式请求
  onUnmounted(() => {
    abortController?.abort();
    abortController = null;
  });

  /**
   * 生成一条本地消息键
   */
  function nextMessageKey(): string {
    messageKeySeed += 1;
    return `local-${messageKeySeed}`;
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
    // 会话事件: 后端在首个事件下发本次会话 id
    if (name === 'meta') {
      try {
        const meta = JSON.parse(data) as { sessionId?: string };
        if (meta.sessionId) {
          activeSessionId.value = String(meta.sessionId);
        }
      } catch {
        // meta 解析失败不影响对话主流程
      }
      return;
    }
    // 思考过程事件: 记录到当前助手消息, 由气泡内的折叠面板展示
    if (name === 'reasoning') {
      const last = messages.value[messages.value.length - 1];
      if (last && last.role === 'assistant') {
        last.reasoning = data;
      }
      return;
    }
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
   * 整体设置最后一条助手消息内容(同步兜底使用)
   */
  function setAssistantText(text: string) {
    const last = messages.value[messages.value.length - 1];
    if (last && last.role === 'assistant') {
      last.content = text;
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
   * 执行一次流式请求(含失败兜底与状态收尾)
   *
   * @param runner  流式请求(chat / regenerate)
   * @param fallback 首包前即失败时的同步兜底, 返回回答内容
   */
  async function runStream(
    runner: (options: { onEnd: () => void; onMessage: (chunk: string) => void; signal: AbortSignal }) => Promise<void>,
    fallback?: () => Promise<string | undefined>,
  ) {
    streaming.value = true;
    resetStreamState();
    const controller = new AbortController();
    abortController = controller;
    try {
      await runner({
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
      if (!controller.signal.aborted) {
        flushPending();
        if (receivedAny) {
          // 已收到部分内容时只在末尾追加错误提示
          setAssistantText(
            `${messages.value[messages.value.length - 1]?.content ?? ''}\n\n${$t('components.ai-assistant.error')}`,
          );
        } else if (fallback) {
          // SSE 完全不可用时回退同步接口一次
          try {
            setAssistantText((await fallback()) ?? '');
          } catch {
            setAssistantText($t('components.ai-assistant.error'));
          }
        } else {
          setAssistantText($t('components.ai-assistant.error'));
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
      // 刷新会话列表(新会话标题/最后消息时间变化)
      if (activeSessionId.value) {
        void loadSessions();
      }
    }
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
    messages.value.push(
      { key: nextMessageKey(), role: 'user', content: question },
      { key: nextMessageKey(), role: 'assistant', content: '' },
    );
    await runStream(
      (options) => AiApi.chatStream(question, { ...options, sessionId: activeSessionId.value }),
      async () => {
        const { data } = await AiApi.chat(question, activeSessionId.value);
        if (data?.sessionId) {
          activeSessionId.value = data.sessionId;
        }
        // 同步兜底同样回填思考过程
        const last = messages.value[messages.value.length - 1];
        if (last && last.role === 'assistant') {
          last.reasoning = data?.reasoning;
        }
        return data?.content;
      },
    );
  }

  /**
   * 重新生成最后一条助手回答
   */
  async function handleRegenerate() {
    const sessionId = activeSessionId.value;
    const last = messages.value[messages.value.length - 1];
    if (streaming.value || !sessionId || !last || last.role !== 'assistant' || !last.content) {
      return;
    }
    // 清空后等待重新生成的内容
    last.content = '';
    last.reasoning = undefined;
    await runStream(
      (options) => AiApi.regenerateStream(sessionId, options),
      async () => {
        const { data } = await AiApi.regenerate(sessionId);
        // 同步兜底回填思考过程
        last.reasoning = data?.reasoning;
        return data?.content;
      },
    );
  }

  /**
   * 助手消息底部的操作(复制 / 重新生成)
   */
  function renderAssistantActions(item: ChatMessage) {
    return () => {
      const isLast = messages.value[messages.value.length - 1]?.key === item.key;
      const items: ItemType[] = [
        {
          key: 'copy',
          label: $t('components.ai-assistant.copy'),
          icon: h(IconifyIcon, { icon: 'ant-design:copy-outlined' }),
        },
      ];
      if (isLast && item.content) {
        items.push({
          key: 'regenerate',
          label: $t('components.ai-assistant.regenerate'),
          icon: h(IconifyIcon, { icon: 'ant-design:reload-outlined' }),
        });
      }
      return h(Actions, {
        items,
        onClick: (info: ActionsClickInfo) => {
          if (info.key === 'copy') {
            void handleCopy(item.content);
          }
          if (info.key === 'regenerate') {
            void handleRegenerate();
          }
        },
      });
    };
  }

  /**
   * 取气泡对应消息的思考过程(按消息 key 匹配)
   */
  function reasoningOf(item?: { key?: number | string }): string | undefined {
    if (!item || item.key === undefined) {
      return undefined;
    }
    return messages.value.find((message) => message.key === item.key)?.reasoning;
  }

  /**
   * 复制文本到剪贴板
   */
  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      message.success($t('components.ai-assistant.copied'));
    } catch {
      message.error($t('common.failed'));
    }
  }

  /**
   * 点击示例问题填入输入框
   */
  function handlePromptClick(info: PromptsClickInfo) {
    const label = info.data.label;
    if (label) {
      inputText.value = String(label);
    }
  }

  /**
   * 加载当前用户的会话列表
   */
  async function loadSessions() {
    sessionsLoading.value = true;
    try {
      const { data } = await AiApi.sessionPage({ current: 1, size: 50 });
      sessions.value = data?.records ?? [];
    } finally {
      sessionsLoading.value = false;
    }
  }

  /**
   * 加载指定会话的消息明细
   */
  async function loadMessages(sessionId: string) {
    try {
      const { data } = await AiApi.sessionMessages(sessionId);
      messages.value = (data ?? []).map((item) => ({
        key: `server-${item.id}`,
        role: item.role,
        content: item.content,
        reasoning: item.reasoning,
      }));
    } catch {
      // 请求层已提示, 这里只清空展示避免残留上一个会话
      messages.value = [];
    }
  }

  /**
   * 切换会话
   */
  async function handleSessionChange(key: string) {
    if (!key || key === activeSessionId.value) {
      return;
    }
    if (streaming.value) {
      handleStop();
    }
    activeSessionId.value = key;
    await loadMessages(key);
  }

  /**
   * 新建对话(清空当前视图, 首条消息发送时后端建会话)
   */
  function handleNewChat() {
    if (streaming.value) {
      handleStop();
    }
    activeSessionId.value = undefined;
    messages.value = [];
    inputText.value = '';
  }

  /**
   * 会话操作菜单(重命名 / 删除)
   */
  function conversationMenu(item: ConversationItemType): MenuProps {
    return {
      items: [
        {
          key: 'rename',
          label: $t('components.ai-assistant.rename'),
          icon: h(IconifyIcon, { icon: 'ant-design:edit-outlined' }),
        },
        { type: 'divider' },
        {
          key: 'delete',
          label: $t('components.ai-assistant.delete'),
          danger: true,
          icon: h(IconifyIcon, { icon: 'ant-design:delete-outlined' }),
        },
      ],
      onClick: (info) => {
        const session = sessions.value.find((row) => row.id === String(item.key));
        if (!session) {
          return;
        }
        if (info.key === 'rename') {
          handleOpenRename(session.id, session.title);
        }
        if (info.key === 'delete') {
          handleDeleteSession(session.id);
        }
      },
    };
  }

  /**
   * 打开重命名弹窗
   */
  function handleOpenRename(sessionId: string, title: string) {
    renameSessionId.value = sessionId;
    renameTitle.value = title;
    renameOpen.value = true;
  }

  /**
   * 确认重命名
   */
  async function handleRenameConfirm() {
    const sessionId = renameSessionId.value;
    const title = renameTitle.value.trim();
    if (!sessionId || !title) {
      return;
    }
    renameLoading.value = true;
    try {
      await AiApi.renameSession(sessionId, title);
      renameOpen.value = false;
      message.success($t('common.success'));
      await loadSessions();
    } finally {
      renameLoading.value = false;
    }
  }

  /**
   * 删除会话(二次确认)
   */
  function handleDeleteSession(sessionId: string) {
    confirm({
      // 确认
      title: $t('common.confirm'),
      // 删除后会话与消息将无法恢复, 确认删除？
      content: $t('components.ai-assistant.deleteConfirm'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        await AiApi.deleteSession(sessionId);
        message.success($t('common.success'));
        // 删除的是当前会话时清空对话区
        if (activeSessionId.value === sessionId) {
          activeSessionId.value = undefined;
          messages.value = [];
        }
        await loadSessions();
      },
    });
  }
</script>

<template>
  <a-drawer
    :open="open"
    placement="right"
    default-size="max(900px, 50%)"
    :title="$t('components.ai-assistant.title')"
    :styles="{ body: { padding: '12px 16px', overflow: 'hidden' }, header: { paddingInline: '16px' } }"
    @close="emit('update:open', false)"
  >
    <div class="ai-layout">
      <!-- 左侧: 会话列表(新建会话 + 历史会话) -->
      <aside class="ai-sider">
        <!-- 国际化：会话 -->
        <Conversations
          class="ai-sider__list"
          :items="sessionItems"
          :active-key="activeSessionId"
          :menu="conversationMenu"
          :creation="{ label: $t('components.ai-assistant.newChat'), onClick: handleNewChat }"
          :on-active-change="handleSessionChange"
        />
        <a-spin v-if="sessionsLoading" class="ai-sider__loading" size="small" />
      </aside>
      <!-- 右侧: 空态引导 / 消息区 / 输入区 -->
      <section class="ai-main">
        <div v-if="messages.length === 0" class="ai-welcome">
          <Welcome
            :icon="welcomeIcon"
            :title="$t('components.ai-assistant.title')"
            :description="$t('components.ai-assistant.emptyHint')"
          />
          <Prompts class="ai-prompts" :items="promptItems" :wrap="true" @item-click="handlePromptClick" />
        </div>
        <div v-else class="ai-messages">
          <BubbleList
            :items="bubbleItems"
            :role="bubbleRoleConfig"
            :styles="{ root: { height: '100%' } }"
            :auto-scroll="true"
          >
            <template #contentRender="{ content, role, item }">
              <template v-if="role === 'ai'">
                <!-- 思考过程折叠块(仅在配置开启且模型返回时出现) -->
                <Think
                  v-if="reasoningOf(item)"
                  class="ai-think"
                  :title="$t('components.ai-assistant.thinking')"
                  :default-expanded="false"
                >
                  {{ reasoningOf(item) }}
                </Think>
                <MdPreview v-if="content" :model-value="String(content)" />
              </template>
              <template v-else>{{ content }}</template>
            </template>
          </BubbleList>
        </div>
        <div class="ai-input">
          <!-- 国际化：输入框占位（Enter 发送 / Shift+Enter 换行提示） -->
          <Sender
            v-model:value="inputText"
            :loading="streaming"
            :auto-size="{ minRows: 2, maxRows: 6 }"
            :placeholder="$t('components.ai-assistant.placeholder')"
            :on-submit="handleSend"
            :on-cancel="handleStop"
          />
        </div>
      </section>
    </div>
    <!-- 重命名会话弹窗 -->
    <a-modal
      v-model:open="renameOpen"
      :title="$t('components.ai-assistant.renameTitle')"
      :confirm-loading="renameLoading"
      :ok-button-props="{ disabled: !renameTitle.trim() }"
      @ok="handleRenameConfirm"
    >
      <a-input v-model:value="renameTitle" :maxlength="100" />
    </a-modal>
  </a-drawer>
</template>

<style scoped>
  /* 抽屉内容: 左侧会话列表 + 右侧对话区 */
  .ai-layout {
    display: flex;
    gap: 16px;
    height: 100%;
  }

  .ai-sider {
    position: relative;
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 8px;
    width: 220px;
    min-height: 0;
    padding-right: 12px;
    border-right: 1px solid hsl(var(--border));
  }

  .ai-sider__list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .ai-sider__loading {
    position: absolute;
    top: 8px;
    right: 20px;
  }

  .ai-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    min-height: 0;
  }

  /* 空态: 欢迎 + 示例问题 */
  .ai-welcome {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 16px;
    align-items: center;
    justify-content: center;
    min-height: 0;
    overflow-y: auto;
  }

  .ai-welcome__icon {
    font-size: 40px;
    color: hsl(var(--primary));
  }

  .ai-prompts {
    width: 100%;
    max-width: 640px;
  }

  .ai-messages {
    flex: 1;
    min-height: 0;
  }

  /* Markdown 预览在气泡内去边距, 与气泡内边距合并 */
  .ai-messages :deep(.md-editor-preview-wrapper) {
    padding: 0;
  }

  .ai-messages :deep(.md-editor-preview) {
    padding: 0;
    font-size: 14px;
    line-height: 1.6;
    background: transparent;
  }

  .ai-messages :deep(.md-editor-preview > :first-child) {
    margin-top: 0;
  }

  .ai-messages :deep(.md-editor-preview > :last-child) {
    margin-bottom: 0;
  }

  /* 思考过程折叠块: 与正文留出间距 */
  .ai-think {
    margin-bottom: 8px;
  }

  .ai-input {
    flex-shrink: 0;
  }
</style>
