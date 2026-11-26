<script lang="ts" setup>
  import type {
    ActionsClickInfo,
    BubbleItemType,
    ConversationItemType,
    ItemType,
    PromptsClickInfo,
    PromptsItemType,
    ThoughtChainItemType,
  } from '@antdv-next/x';
  import type { MenuProps } from 'antdv-next';

  import type { AiChatSession, AiChatStreamOptions, AiToolEvent } from '#/api/ai/ai-api';

  import { computed, h, onUnmounted, ref, watch } from 'vue';
  import { useRouter } from 'vue-router';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';

  import { Actions, BubbleList, Conversations, Prompts, Sender, Think, ThoughtChain, Welcome } from '@antdv-next/x';
  import { sanitizeHtml } from '@daxpay/ui-biz/utils/sanitize-html';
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

  /** 本轮工具执行步骤(流式接收期间实时更新) */
  interface ToolStep {
    /** 步骤唯一键 */
    key: string;
    /** 工具方法名(如 queryPayTrade) */
    toolName: string;
    /** 执行状态: loading-执行中 / success-成功 / error-失败 / abort-已中止 */
    status: 'abort' | 'error' | 'loading' | 'success';
    /** 执行耗时毫秒(结束时回填; 后端 Long 序列化为字符串, 仅展示用) */
    costMs?: number | string;
  }

  /** 组件属性: open 抽屉开关 */
  interface Props {
    open: boolean;
  }

  const props = defineProps<Props>();

  const emit = defineEmits<{ 'update:open': [value: boolean] }>();

  const { confirm, message } = useMessage();

  const router = useRouter();

  // 对话消息列表
  const messages = ref<ChatMessage[]>([]);
  // 输入内容
  const inputText = ref('');
  // 是否正在流式接收
  const streaming = ref(false);
  // 本轮工具执行步骤
  const toolSteps = ref<ToolStep[]>([]);
  // 工具步骤展开态(生成期间强制展开, 完成后收起为摘要行, 点击可再展开)
  const toolExpanded = ref(true);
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
  // 本地消息键自增种子
  let messageKeySeed = 0;
  // 工具步骤键自增种子
  let toolStepSeed = 0;

  /** 动作标记类型 → 目标路由(运营端后端菜单动态路由, path 对应 iam_perm_menu)与筛选参数名 */
  const ACTION_ROUTES: Record<string, { path: string; queryField?: string }> = {
    // 支付交易列表
    trade: { path: '/trade/pay-trade', queryField: 'tradeNo' },
    // 支付订单列表(页面已支持按路由 bizOrderNo 预填筛选)
    order: { path: '/trade/pay-order/normal', queryField: 'bizOrderNo' },
    // 退款订单列表
    refund: { path: '/trade/refund-order', queryField: 'refundNo' },
    // 商户列表
    merchant: { path: '/payment/merchant/info', queryField: 'mchNo' },
    // 商户应用列表
    app: { path: '/payment/merchant/app', queryField: 'appId' },
  };

  /** AI 回答中的动作标记(如 [action:trade:PAY123]), 渲染前替换为可点击链接 */
  const ACTION_MARKER_RE = /\[action:(trade|order|refund|merchant|app):([^\]]+?)\]/g;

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
   * 处理工具执行事件(start 追加步骤, end 回填耗时与成败)
   */
  function handleToolEvent(event: AiToolEvent) {
    if (event.phase === 'start') {
      toolStepSeed += 1;
      toolSteps.value.push({
        key: `tool-${toolStepSeed}`,
        toolName: event.toolName,
        status: 'loading',
      });
      return;
    }
    // end: 回填最后一个同名执行中的步骤(同名工具可能串联调用多次)
    for (let i = toolSteps.value.length - 1; i >= 0; i -= 1) {
      const step = toolSteps.value[i]!;
      if (step.toolName === event.toolName && step.status === 'loading') {
        step.status = event.success ? 'success' : 'error';
        step.costMs = event.costMs;
        break;
      }
    }
  }

  /** 工具步骤的描述文案(执行中/完成耗时/失败/已中止) */
  function toolStepDescription(step: ToolStep): string {
    if (step.status === 'loading') {
      // 正在查询
      return $t('components.ai-assistant.toolRunning');
    }
    if (step.status === 'error') {
      // 失败
      return $t('components.ai-assistant.toolFailed');
    }
    if (step.status === 'abort') {
      // 已中止
      return $t('components.ai-assistant.toolAborted');
    }
    // 完成 {costMs}ms
    return `${$t('components.ai-assistant.toolDone')} ${step.costMs ?? 0}ms`;
  }

  // 工具步骤 → ThoughtChain 节点(实时反映执行进度)
  const toolChainItems = computed<ThoughtChainItemType[]>(() =>
    toolSteps.value.map((step) => ({
      key: step.key,
      title: step.toolName,
      description: toolStepDescription(step),
      status: step.status,
    })),
  );

  /**
   * 构造流式事件的统一回调(对话与重新生成共用)
   *
   * SSE 分帧与事件类型识别在 ai-api 层完成, 此处只按类型响应
   */
  function streamCallbacks(): AiChatStreamOptions {
    return {
      // 正文增量
      onMessage: appendStreamText,
      // 会话 id(新会话由后端创建)
      onMeta: (sessionId) => {
        activeSessionId.value = sessionId;
      },
      // 思考过程: 记录到当前助手消息, 由气泡内的折叠面板展示
      onReasoning: (text) => {
        const last = messages.value[messages.value.length - 1];
        if (last && last.role === 'assistant') {
          last.reasoning = text;
        }
      },
      // 工具执行过程
      onTool: handleToolEvent,
      // 错误事件: 追加错误消息并结束本轮流式接收
      onError: (text) => {
        appendStreamText(text || $t('components.ai-assistant.error'));
        flushPending();
        handleStop();
      },
    };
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
    runner: (options: AiChatStreamOptions) => Promise<void>,
    fallback?: () => Promise<string | undefined>,
  ) {
    streaming.value = true;
    resetStreamState();
    // 本轮工具步骤清空, 生成期间保持展开实时展示
    toolSteps.value = [];
    toolExpanded.value = true;
    const controller = new AbortController();
    abortController = controller;
    try {
      await runner({
        ...streamCallbacks(),
        signal: controller.signal,
        onEnd: () => {
          // 流正常结束: 冲刷残留文本
          flushPending();
          streaming.value = false;
        },
      });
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
      // 中止/异常时残留执行中的工具步骤标记为已中止
      toolSteps.value.forEach((step) => {
        if (step.status === 'loading') {
          step.status = 'abort';
        }
      });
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
   * 渲染助手回答: 把动作标记([action:trade:xxx])替换为可点击的"查看详情"链接
   *
   * 链接 href 用 #action= 前缀占位, 点击由 handleContentClick 委托拦截跳转;
   * 历史消息走同一渲染路径, 动作链接同样生效
   */
  function renderAssistantContent(content: string): string {
    // 查看详情
    const label = $t('components.ai-assistant.viewDetail');
    return String(content).replaceAll(
      ACTION_MARKER_RE,
      (_match, type: string, id: string) => `[${label}](#action=${type}&id=${encodeURIComponent(id)})`,
    );
  }

  /**
   * 拦截气泡内容中 #action= 链接的点击, 按类型跳转对应管理页(事件委托)
   */
  function handleContentClick(event: MouseEvent) {
    const anchor = (event.target as HTMLElement | null)?.closest('a[href^="#action="]');
    if (!anchor) {
      return;
    }
    // 阻止浏览器默认锚点跳转
    event.preventDefault();
    const params = new URLSearchParams((anchor.getAttribute('href') ?? '').slice(1));
    const type = params.get('action') ?? '';
    const id = params.get('id') ?? '';
    const actionRoute = ACTION_ROUTES[type];
    // 未知类型/缺 id 时保持纯文本语义, 不跳转不报错
    if (!type || !id || !actionRoute) {
      return;
    }
    // 关闭抽屉展示目标页面
    emit('update:open', false);
    router.push({
      path: actionRoute.path,
      query: actionRoute.queryField ? { [actionRoute.queryField]: id } : undefined,
    });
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
    // 切换会话时清掉上一轮的工具步骤展示
    toolSteps.value = [];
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
    toolSteps.value = [];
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
                <!-- 动作链接点击由容器事件委托拦截(handleContentClick) -->
                <div v-if="content" class="ai-md" @click="handleContentClick">
                  <MdPreview :model-value="renderAssistantContent(String(content))" :sanitize="sanitizeHtml" />
                </div>
              </template>
              <template v-else>{{ content }}</template>
            </template>
          </BubbleList>
        </div>
        <!-- 本轮工具执行步骤: 生成期间实时展示, 完成后收起为摘要行可点击展开 -->
        <div v-if="toolSteps.length > 0" class="ai-tools">
          <!-- 国际化：已执行 {count} 项查询 -->
          <button v-if="!streaming" type="button" class="ai-tools__summary" @click="toolExpanded = !toolExpanded">
            <IconifyIcon icon="ant-design:history-search-outlined" class="ai-tools__icon" />
            <span>{{ $t('components.ai-assistant.toolStepsSummary', { count: toolSteps.length }) }}</span>
            <IconifyIcon
              :icon="toolExpanded ? 'ant-design:up-outlined' : 'ant-design:down-outlined'"
              class="ai-tools__icon"
            />
          </button>
          <div v-if="streaming || toolExpanded" class="ai-tools__chain">
            <ThoughtChain :items="toolChainItems" />
          </div>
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

  /* 工具执行步骤区: 生成期间实时展示, 完成后收起为摘要行 */
  .ai-tools {
    flex-shrink: 0;
  }

  .ai-tools__summary {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    padding: 2px 8px;
    font-size: 12px;
    line-height: 20px;
    color: hsl(var(--primary));
    cursor: pointer;
    background: transparent;
    border: 1px solid hsl(var(--border));
    border-radius: 6px;
    transition: opacity 0.2s;
  }

  .ai-tools__summary:hover {
    opacity: 0.8;
  }

  .ai-tools__icon {
    font-size: 12px;
  }

  .ai-tools__chain {
    padding: 6px 10px;
    margin-top: 4px;
    border: 1px solid hsl(var(--border));
    border-radius: 8px;
  }

  .ai-input {
    flex-shrink: 0;
  }
</style>
