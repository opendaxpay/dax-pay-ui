<script lang="ts" setup>
  import type { AbnormalOrderResult } from '#/api/payment/order/abnormal-order.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  import { FUND_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';
  import { currencyLabel } from '@daxpay/ui-biz/utils/currency';
  import { formatFen as formatAmount, toNumber } from '@daxpay/ui-biz/utils/pay-amount';
  import { useClipboard } from '@vueuse/core';

  import { DescGrid, type DescItem, hasVisibleItem } from '#/components/detail';
  import { useMessage } from '#/hooks/useMessage';

  import { useOrderLabels } from './composables/useOrderLabels';

  defineOptions({ name: 'AbnormalOrderDetailDrawer' });

  const props = withDefaults(
    defineProps<{
      /** 确认成功处理器(列表页注入, 复用确认弹窗与 API; 返回是否处置成功; 不传则无处置按钮) */
      confirmHandler?: (row: AbnormalOrderResult) => Promise<boolean>;
      /** 忽略处理器(列表页注入; 返回是否处置成功; 不传则无处置按钮) */
      ignoreHandler?: (row: AbnormalOrderResult) => Promise<boolean>;
      /** 是否打开 */
      open: boolean;
      /** 待处理时的底部提示(由调用方按端/权限注入) */
      pendingTip: string;
      /** 详情数据(列表行 + 详情接口刷新后的完整数据) */
      record: AbnormalOrderResult;
      /** 是否显示商户行(仅运营端) */
      showMerchant?: boolean;
    }>(),
    { confirmHandler: undefined, ignoreHandler: undefined, showMerchant: false },
  );

  const emit = defineEmits<{
    'update:open': [value: boolean];
  }>();

  // 异常类型 → 词条 key(类型码由后端下发, 文案随语言切换)
  const ABNORMAL_TYPE_KEY: Record<string, string> = {
    close_paid: 'typeClosePaid',
    fail_paid: 'typeFailPaid',
    cancel_paid: 'typeCancelPaid',
    amount_mismatch: 'typeAmountMismatch',
    success_conflict: 'typeSuccessConflict',
  };

  // 异常类型 → 指引文案词条 key(头部卡说明行)
  const GUIDE_KEY: Record<string, string> = {
    close_paid: 'guideClosePaid',
    fail_paid: 'guideFailPaid',
    cancel_paid: 'guideCancelPaid',
    amount_mismatch: 'guideAmountMismatch',
    success_conflict: 'guideSuccessConflict',
  };

  /**
   * 证据白名单(通道原始字段键名不区分大小写 → 展示标签词条)
   *
   * 按类别各取首个命中值(顶层优先, 其次一层嵌套对象如 data 内),
   * 金额/状态/时间一律显示通道原值, 不换算不翻译
   */
  const EVIDENCE_GROUPS: { keys: string[]; labelKey: string }[] = [
    { keys: ['trade_no', 'out_trade_no', 'transaction_no', 'order_no'], labelKey: 'evTradeNo' },
    { keys: ['amount', 'total_amount', 'total_fee', 'pay_amount'], labelKey: 'evAmount' },
    { keys: ['status', 'trade_state', 'result_code'], labelKey: 'evStatus' },
    { keys: ['finish_time', 'time_end'], labelKey: 'evFinishTime' },
    { keys: ['pay_time'], labelKey: 'evPayTime' },
    { keys: ['success_time'], labelKey: 'evSuccessTime' },
    { keys: ['way', 'pay_type'], labelKey: 'evWay' },
    { keys: ['provider'], labelKey: 'evProvider' },
  ];

  /** 证据关键字段行(标签 + 通道原值) */
  interface EvidenceRow {
    label: string;
    value: string;
  }

  /** 证据嵌套 JSON 子块(字段值本身是 JSON 字符串且能解析时) */
  interface EvidenceBlock {
    /** 原字段名(作为子块标题) */
    key: string;
    /** 数组渲染小表格, 对象渲染键值, 原始值数组渲染列表 */
    type: 'kv' | 'list' | 'table';
    /** table 表头(取首元素键名) */
    header?: string[];
    /** kv: [键, 值]; list/table: 值 */
    rows: string[][];
  }

  const router = useRouter();
  const { message } = useMessage();
  const { channelLabel, providerLabel } = useOrderLabels();
  const { copy } = useClipboard();

  // 待处理且调用方注入了处置处理器时才显示处置按钮
  const isPending = computed(() => props.record.handleStatus === 'pending');
  const hasHandler = computed(() => !!props.confirmHandler && !!props.ignoreHandler);
  // 成功后状态冲突: 仅留痕不改资金状态, 只提供忽略入口
  const onlyTrace = computed(() => props.record.abnormalType === 'success_conflict');
  const showConfirm = computed(() => isPending.value && hasHandler.value && !onlyTrace.value);
  const showIgnore = computed(() => isPending.value && hasHandler.value);
  const showClose = computed(() => !isPending.value || !hasHandler.value);

  // 通道金额与订单金额是否不一致(通道金额缺失视为无差异)
  const mismatch = computed(
    () =>
      props.record.channelAmount !== null &&
      props.record.channelAmount !== undefined &&
      toNumber(props.record.channelAmount) !== toNumber(props.record.amount),
  );

  /** 底部左侧提示(已处置固定为不可重复操作, 待处理用调用方注入文案) */
  const footTip = computed(() =>
    isPending.value ? props.pendingTip : $t('payment.order.abnormalOrder.footHandledTip'),
  );

  /** 类型/差额说明: 金额不一致时显示差额说明, 其余按异常类型给指引 */
  const conflictNote = computed(() => {
    if (mismatch.value) {
      const diff = Math.abs(toNumber(props.record.amount) ?? 0) - Math.abs(toNumber(props.record.channelAmount) ?? 0);
      return $t('payment.order.abnormalOrder.amountDiffNote', {
        channelAmount: formatAmount(props.record.channelAmount),
        diff: formatAmount(Math.abs(diff)),
        orderAmount: formatAmount(props.record.amount),
      });
    }
    return guideLabel(props.record.abnormalType);
  });

  /**
   * 异常类型展示名(未知类型原样展示)
   */
  function abnormalTypeLabel(type?: string): string {
    const key = type ? ABNORMAL_TYPE_KEY[type] : undefined;
    return key ? $t(`payment.order.abnormalOrder.${key}`) : type || '-';
  }

  /**
   * 异常类型指引文案(未知类型回退空串, 不显示词条 key)
   */
  function guideLabel(type?: string): string {
    const key = type ? GUIDE_KEY[type] : undefined;
    return key ? $t(`payment.order.abnormalOrder.${key}`) : '';
  }

  /**
   * 发现来源展示名(未知来源原样展示)
   */
  function sourceLabel(source?: string): string {
    if (source === 'callback') return $t('payment.order.abnormalOrder.sourceCallback');
    if (source === 'sync') return $t('payment.order.abnormalOrder.sourceSync');
    if (source === 'job') return $t('payment.order.abnormalOrder.sourceJob');
    return source || '-';
  }

  /** 商户展示名(名称 + 编号) */
  const merchantText = computed(() => {
    const { mchName, mchNo } = props.record;
    if (mchName && mchNo) {
      return `${mchName} (${mchNo})`;
    }
    return mchName || mchNo || '';
  });

  /** 订单信息字段(资金交易号因含跳转链接单独渲染, 不在此列; 两列布局避免长单号折行) */
  const orderItems = computed<DescItem[]>(() => {
    const items: DescItem[] = [
      { label: $t('payment.order.field.title'), span: 2, value: props.record.title },
      { copyable: true, label: $t('payment.order.field.bizOrderNo'), mono: true, value: props.record.bizOrderNo },
    ];
    if (props.showMerchant) {
      items.push({ label: $t('payment.order.field.merchant'), value: merchantText.value });
    }
    items.push(
      { label: $t('payment.order.abnormalOrder.appLabel'), value: props.record.appId },
      { label: $t('payment.order.field.currency'), value: currencyLabel(props.record.currency) },
    );
    return items;
  });

  /** 通道信息字段(通道/渠道与其他页面一致, 翻译为展示名) */
  const channelItems = computed<DescItem[]>(() => [
    { label: $t('payment.order.field.channel'), value: channelLabel(props.record.channel) },
    { label: $t('payment.order.field.provider'), value: providerLabel(props.record.provider) },
    {
      copyable: true,
      label: $t('payment.order.field.channelMchNo'),
      mono: true,
      value: props.record.channelMchNo,
    },
    {
      copyable: true,
      label: $t('payment.order.abnormalOrder.outTradeNoLabel'),
      mono: true,
      span: 2,
      value: props.record.outOrderNo,
    },
    {
      label: $t('payment.order.abnormalOrder.discoverTimeLabel'),
      value: formatDateTime(props.record.createTime) || '',
    },
  ]);

  /** 处置记录字段(已处置时显示) */
  const handleItems = computed<DescItem[]>(() => [
    { label: $t('payment.order.abnormalOrder.handleActionLabel'), value: handleActionLabel(props.record.handleAction) },
    { label: $t('payment.order.abnormalOrder.handler'), value: props.record.handler },
    {
      label: $t('payment.order.abnormalOrder.handleTime'),
      value: formatDateTime(props.record.handleTime) || '',
    },
    { label: $t('payment.order.abnormalOrder.handleRemark'), span: 2, value: props.record.handleRemark },
  ]);

  /** 证据解析结果(回调报文 JSON) */
  const evidence = computed(() => parseEvidence(props.record.callbackNotifyInfo));
  /** 原始报文快照(格式化 JSON, 解析失败时原样) */
  const rawText = computed(() => formatNotifyInfo(props.record.callbackNotifyInfo));

  /**
   * 处置动作展示名
   */
  function handleActionLabel(action?: string): string {
    if (action === 'confirm_success') {
      return $t('payment.order.abnormalOrder.confirmSuccess');
    }
    if (action === 'ignore') {
      return $t('payment.order.abnormalOrder.ignore');
    }
    return action || '-';
  }

  /**
   * 资金状态标签颜色(与资金交易列表同套映射: 成功绿/处理中蓝/失败红/其余灰)
   */
  function fundStatusColor(status?: string): string {
    return resolveTagColor(FUND_STATUS_TAG_COLOR, status);
  }

  /**
   * 处理状态标签颜色(待处理橙/已确认成功绿/已忽略灰)
   */
  function handleStatusColor(status?: string): string {
    if (status === 'pending') return 'warning';
    if (status === 'confirmed') return 'success';
    return 'default';
  }

  /**
   * 处理状态展示名
   */
  function handleStatusLabel(status?: string): string {
    if (status === 'pending') return $t('payment.order.abnormalOrder.statusPending');
    if (status === 'confirmed') return $t('payment.order.abnormalOrder.statusConfirmed');
    if (status === 'ignored') return $t('payment.order.abnormalOrder.statusIgnored');
    return status || '-';
  }

  /**
   * 资金状态展示名(复用资金凭证状态词条)
   */
  function fundStatusLabel(status?: string): string {
    if (!status) return '-';
    return $t(`payment.order.fundStatus.${status}`);
  }

  /**
   * 格式化报文 JSON(解析失败时原样返回)
   */
  function formatNotifyInfo(raw?: string): string {
    if (!raw) return '';
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }

  /**
   * 解析报文并提取证据(关键字段行 + 嵌套 JSON 子块)
   */
  function parseEvidence(raw?: string): undefined | { blocks: EvidenceBlock[]; rows: EvidenceRow[] } {
    const parsed = parseJsonObject(raw);
    if (!parsed) {
      return undefined;
    }
    return {
      rows: extractEvidenceRows(parsed),
      blocks: extractEvidenceBlocks(parsed),
    };
  }

  /**
   * 解析报文为对象(非对象/解析失败返回 undefined)
   */
  function parseJsonObject(raw?: string): Record<string, unknown> | undefined {
    if (!raw) {
      return undefined;
    }
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * 提取关键字段行: 按白名单类别顺序, 顶层优先、其次一层嵌套对象, 每类别取首个命中
   */
  function extractEvidenceRows(parsed: Record<string, unknown>): EvidenceRow[] {
    // 待搜索作用域: 顶层 + 一层嵌套普通对象(键统一转小写做不区分大小写匹配)
    const scopes: Record<string, unknown>[] = [lowerKeys(parsed)];
    for (const value of Object.values(parsed)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        scopes.push(lowerKeys(value as Record<string, unknown>));
      }
    }
    const rows: EvidenceRow[] = [];
    for (const group of EVIDENCE_GROUPS) {
      for (const scope of scopes) {
        const hit = group.keys.find((key) => scope[key] !== undefined && scope[key] !== null && scope[key] !== '');
        if (hit !== undefined) {
          rows.push({ label: $t(`payment.order.abnormalOrder.${group.labelKey}`), value: toText(scope[hit]) });
          break;
        }
      }
    }
    return rows;
  }

  /**
   * 提取嵌套 JSON 子块: 字段值本身是 JSON 字符串且能解析为对象/数组时
   */
  function extractEvidenceBlocks(parsed: Record<string, unknown>): EvidenceBlock[] {
    const entries: [string, unknown][] = [...Object.entries(parsed)];
    for (const value of Object.values(parsed)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        entries.push(...Object.entries(value as Record<string, unknown>));
      }
    }
    const blocks: EvidenceBlock[] = [];
    for (const [key, value] of entries) {
      if (typeof value !== 'string') {
        continue;
      }
      let inner: unknown;
      try {
        inner = JSON.parse(value);
      } catch {
        // 非 JSON 字符串不做子块展示, 原始报文里可见
        continue;
      }
      if (Array.isArray(inner)) {
        const allObject =
          inner.length > 0 && inner.every((item) => item && typeof item === 'object' && !Array.isArray(item));
        if (allObject) {
          // 对象数组: 渲染小表格, 表头取首元素键名
          const header = Object.keys(inner[0] as Record<string, unknown>);
          blocks.push({
            header,
            key,
            rows: inner.map((item) => header.map((col) => toText((item as Record<string, unknown>)[col]))),
            type: 'table',
          });
        } else {
          // 原始值数组: 渲染单值列表, 统一按行数组结构存放
          blocks.push({ key, rows: inner.map((item) => [toText(item)]), type: 'list' });
        }
      } else if (inner && typeof inner === 'object') {
        blocks.push({
          key,
          rows: Object.entries(inner as Record<string, unknown>).map(([k, v]) => [k, toText(v)]),
          type: 'kv',
        });
      }
    }
    return blocks;
  }

  /**
   * 键名统一转小写(证据白名单不区分大小写匹配)
   */
  function lowerKeys(record: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key.toLowerCase(), value]));
  }

  /**
   * 证据原值转文本(对象/数组序列化为 JSON, 其余 String)
   */
  function toText(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }

  /** 嵌套明细字段名 → 词条 key(常见商品字段; 未收录的字段名原样展示) */
  const NESTED_FIELD_KEYS: Record<string, string> = {
    goods_detail: 'evFieldGoodsDetail',
    goodsid: 'evFieldGoodsId',
    goodsname: 'evFieldGoodsName',
    quantity: 'evFieldQuantity',
    unitprice: 'evFieldUnitPrice',
    category: 'evFieldCategory',
    description: 'evFieldDescription',
    showurl: 'evFieldShowUrl',
    subtotal: 'evFieldSubtotal',
    amount: 'evFieldAmount',
  };

  /**
   * 嵌套明细字段名展示(= 或 商品字段按词条翻译, 其余保留原字段名)
   */
  function nestedFieldLabel(raw: string): string {
    const key = NESTED_FIELD_KEYS[raw.toLowerCase()];
    return key ? $t(`payment.order.abnormalOrder.${key}`) : raw;
  }

  /**
   * 复制原始报文快照(原始格式化 JSON)
   */
  async function handleCopyRaw() {
    await copy(rawText.value);
    // 复制成功
    message.success($t('common.copySuccess'));
  }

  /**
   * 复制资金交易号
   */
  async function handleCopyTradeNo() {
    if (!props.record.tradeNo) {
      return;
    }
    await copy(props.record.tradeNo);
    // 复制成功
    message.success($t('common.copySuccess'));
  }

  /**
   * 跳转资金交易列表并按交易号预填查询
   *
   * 异常单数据无订单容器 id, 无法直达支付详情页; 资金交易列表支持
   * tradeNo query 预填(该交易缺容器时在列表内也能看到完整通道信息)
   */
  function goTradeDetail() {
    if (!props.record.tradeNo) {
      return;
    }
    emit('update:open', false);
    router.push({ path: '/trade/pay-trade', query: { tradeNo: props.record.tradeNo } });
  }

  /**
   * 关闭抽屉
   */
  function close() {
    emit('update:open', false);
  }

  /** 确认成功按钮 loading */
  const confirmLoading = ref(false);
  /** 忽略按钮 loading */
  const ignoreLoading = ref(false);

  /**
   * 底部确认成功(复用列表页确认弹窗与 API, 处置成功后关闭抽屉)
   */
  async function onConfirm() {
    if (!props.confirmHandler) {
      return;
    }
    confirmLoading.value = true;
    try {
      const ok = await props.confirmHandler(props.record);
      if (ok) {
        close();
      }
    } finally {
      confirmLoading.value = false;
    }
  }

  /**
   * 底部忽略(复用列表页忽略确认与 API, 处置成功后关闭抽屉)
   */
  async function onIgnore() {
    if (!props.ignoreHandler) {
      return;
    }
    ignoreLoading.value = true;
    try {
      const ok = await props.ignoreHandler(props.record);
      if (ok) {
        close();
      }
    } finally {
      ignoreLoading.value = false;
    }
  }
</script>

<template>
  <a-drawer
    :open="open"
    :default-size="800"
    destroy-on-hidden
    @close="close"
    @update:open="emit('update:open', $event)"
  >
    <template #title>
      <div class="flex items-center gap-2">
        <span>{{ $t('payment.order.abnormalOrder.detail') }}</span>
        <a-tag color="error">{{ abnormalTypeLabel(record.abnormalType) }}</a-tag>
      </div>
    </template>

    <!-- 头部卡: 金额大字 + 状态对照 + 类型/差额说明 -->
    <div class="rounded-lg bg-muted p-5">
      <div class="mb-4 flex flex-wrap gap-x-10 gap-y-3">
        <div>
          <div class="text-xs text-muted-foreground">{{ $t('payment.order.abnormalOrder.orderAmountLabel') }}</div>
          <div class="text-3xl font-semibold leading-relaxed">{{ formatAmount(record.amount) }}</div>
        </div>
        <div v-if="record.channelAmount !== null && record.channelAmount !== undefined">
          <div class="text-xs text-muted-foreground">{{ $t('payment.order.abnormalOrder.channelAmount') }}</div>
          <div class="text-3xl font-semibold leading-relaxed" :class="mismatch ? 'text-red-600' : ''">
            {{ formatAmount(record.channelAmount) }}
            <span v-if="mismatch" class="ml-2 text-xs font-normal">{{
              $t('payment.order.abnormalOrder.amountMismatchTag')
            }}</span>
          </div>
        </div>
      </div>
      <!-- 状态对照: 平台资金状态 → 通道侧状态 → 处理状态 -->
      <div class="flex flex-col items-stretch gap-2 md:flex-row md:items-center">
        <div class="min-w-0 flex-1 rounded-lg border bg-background p-2.5">
          <div class="text-xs text-muted-foreground">{{
            $t('payment.order.abnormalOrder.statusContrastPlatform')
          }}</div>
          <a-tag :color="fundStatusColor(record.tradeStatus)">{{ fundStatusLabel(record.tradeStatus) }}</a-tag>
        </div>
        <span class="text-muted-foreground md:px-1">→</span>
        <div class="min-w-0 flex-1 rounded-lg border bg-background p-2.5">
          <div class="text-xs text-muted-foreground">{{ $t('payment.order.abnormalOrder.channelStatusLabel') }}</div>
          <a-tag :color="fundStatusColor(record.channelStatus)">{{ fundStatusLabel(record.channelStatus) }}</a-tag>
        </div>
        <span class="text-muted-foreground md:px-1">→</span>
        <div class="min-w-0 flex-1 rounded-lg border bg-background p-2.5">
          <div class="text-xs text-muted-foreground">{{ $t('payment.order.abnormalOrder.handleStatusLabel') }}</div>
          <a-tag :color="handleStatusColor(record.handleStatus)">{{ handleStatusLabel(record.handleStatus) }}</a-tag>
        </div>
      </div>
      <!-- 类型说明(金额不一致时显示差额说明) -->
      <div class="mt-3">
        <a-alert :type="onlyTrace ? 'info' : 'warning'" :message="conflictNote" />
      </div>
    </div>

    <!-- 订单信息 -->
    <div class="mt-5">
      <h3 class="mb-3 text-sm font-semibold">{{ $t('payment.order.abnormalOrder.sectionOrder') }}</h3>
      <div v-if="record.tradeNo" class="mb-2.5 flex min-w-0 items-baseline gap-2 text-sm">
        <span class="w-[84px] flex-none text-xs text-muted-foreground">{{ $t('payment.order.field.tradeNo') }}</span>
        <span class="min-w-0 break-all font-mono">{{ record.tradeNo }}</span>
        <a-tooltip :title="$t('common.copy')">
          <a-button
            type="text"
            size="small"
            class="h-auto flex-none px-1!"
            :aria-label="$t('common.copy')"
            @click="handleCopyTradeNo"
          >
            <IconifyIcon icon="ant-design:copy-outlined" class="text-xs text-muted-foreground" />
          </a-button>
        </a-tooltip>
        <a-button type="link" size="small" class="h-auto flex-none px-1!" @click="goTradeDetail">
          {{ $t('payment.order.abnormalOrder.tradeDetailLink') }}
        </a-button>
      </div>
      <DescGrid :columns="2" :items="orderItems" />
    </div>

    <!-- 通道信息 -->
    <div class="mt-5">
      <h3 class="mb-3 text-sm font-semibold">{{ $t('payment.order.abnormalOrder.sectionChannel') }}</h3>
      <DescGrid :columns="2" :items="channelItems" />
    </div>

    <!-- 通道证据 -->
    <div class="mt-5">
      <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span>{{ $t('payment.order.abnormalOrder.sectionEvidence') }}</span>
        <span class="text-xs font-normal text-muted-foreground">{{
          $t('payment.order.abnormalOrder.evidenceHint')
        }}</span>
      </h3>
      <template v-if="evidence">
        <div v-if="evidence.rows.length > 0" class="flex flex-col">
          <div
            v-for="row in evidence.rows"
            :key="row.label"
            class="flex items-baseline gap-6 border-b border-dashed py-2 text-sm last:border-b-0"
          >
            <span class="w-28 flex-none text-xs text-muted-foreground">{{ row.label }}</span>
            <span class="min-w-0 break-all font-mono">{{ row.value }}</span>
          </div>
        </div>
        <!-- 嵌套 JSON 子块: 数组渲染小表格, 对象渲染键值 -->
        <div v-for="block in evidence.blocks" :key="block.key" class="mt-3 min-w-0">
          <div class="mb-1 text-sm font-medium text-muted-foreground">{{ nestedFieldLabel(block.key) }}</div>
          <div v-if="block.type === 'table'" class="overflow-x-auto">
            <table class="w-full border-collapse rounded-md border text-sm">
              <thead>
                <tr>
                  <th
                    v-for="col in block.header"
                    :key="col"
                    class="border-b bg-muted px-2 py-1.5 text-left text-xs font-medium"
                  >
                    {{ nestedFieldLabel(col) }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in block.rows" :key="index">
                  <td v-for="(cell, cellIndex) in row" :key="cellIndex" class="border-b px-2 py-1.5 break-all">
                    {{ cell }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else-if="block.type === 'kv'" class="flex flex-col">
            <div
              v-for="(row, index) in block.rows"
              :key="index"
              class="flex items-baseline gap-4 border-b border-dashed py-1.5 text-sm last:border-b-0"
            >
              <span class="w-32 flex-none break-all text-muted-foreground">{{ nestedFieldLabel(row[0]!) }}</span>
              <span class="min-w-0 break-all font-mono">{{ row[1] }}</span>
            </div>
          </div>
          <div v-else class="flex flex-col">
            <div
              v-for="(row, index) in block.rows"
              :key="index"
              class="border-b border-dashed py-1.5 text-sm last:border-b-0"
            >
              <span class="min-w-0 break-all font-mono">{{ row[0] }}</span>
            </div>
          </div>
        </div>
        <!-- 原始报文快照: 复制 + 折叠展开 -->
        <div class="mt-3 flex items-center">
          <span class="text-xs text-muted-foreground">{{ $t('payment.order.abnormalOrder.rawSnapshot') }}</span>
          <a-button type="link" size="small" class="!ml-auto" @click="handleCopyRaw">
            {{ $t('common.copy') }}
          </a-button>
        </div>
        <a-collapse>
          <a-collapse-panel key="raw" :header="$t('payment.order.abnormalOrder.rawExpand')">
            <pre
              class="max-h-[320px] overflow-auto rounded-md bg-muted p-3 font-mono text-xs break-all whitespace-pre-wrap"
              >{{ rawText }}</pre
            >
          </a-collapse-panel>
        </a-collapse>
      </template>
      <!-- 无报文快照: 同步查单/定时任务来源未保存通道报文 -->
      <div v-else class="rounded-lg border border-dashed bg-muted p-5 text-center text-sm text-muted-foreground">
        {{ $t('payment.order.abnormalOrder.noEvidence', { source: sourceLabel(record.source) }) }}
      </div>
    </div>

    <!-- 处置记录(已处置时显示) -->
    <div v-if="!isPending && hasVisibleItem(handleItems)" class="mt-5">
      <h3 class="mb-3 text-sm font-semibold">{{ $t('payment.order.abnormalOrder.sectionHandle') }}</h3>
      <DescGrid v-if="!isPending && hasVisibleItem(handleItems)" :columns="2" :items="handleItems" />
    </div>

    <!-- 底部: 处置动作(有权限的运营端) 或 关闭 -->
    <template #footer>
      <div class="flex flex-wrap items-center gap-2">
        <span class="mr-auto min-w-0 text-xs text-muted-foreground">{{ footTip }}</span>
        <a-button v-if="showIgnore" danger :loading="ignoreLoading" @click="onIgnore">
          {{ $t('payment.order.abnormalOrder.ignore') }}
        </a-button>
        <a-button v-if="showConfirm" type="primary" :loading="confirmLoading" @click="onConfirm">
          {{ $t('payment.order.abnormalOrder.confirmSuccess') }}
        </a-button>
        <a-button v-if="showClose" @click="close">
          {{ $t('common.close') }}
        </a-button>
      </div>
    </template>
  </a-drawer>
</template>
