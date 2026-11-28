<script lang="ts" setup>
  import type { PayTradeResult } from '#/api/payment/order/pay-trade.api';
  import type { RefundOrderResult } from '#/api/payment/order/refund-order.api';
  import type { FundFlowResult } from '#/api/payment/record/fund-flow.api';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import DetailSection from '#/components/detail/DetailSection.vue';

  import {
    flowTypeText,
    formatMoney,
    formatNegativeMoney,
    formatTime,
    fundStatusText,
    refundStatusText,
  } from '../../constants';
  import DetailEmpty from '../DetailEmpty.vue';

  defineOptions({ name: 'PayFundTab' });

  /**
   * 支付详情 · 资金与退款 Tab
   *
   * 收款与退款合并为一张资金流水表(按时间正序, 收款在前):
   * 以资金流水为准逐条生成, 流水里缺的收款用资金交易补、缺的退款单(如退款中)用退款记录补;
   * 发起退款入口在头部, 退款行可跳退款详情。
   */
  const props = defineProps<{
    /** 资金流水 */
    fundFlows: FundFlowResult[];
    /** 退款记录 */
    refunds: RefundOrderResult[];
    /** 资金交易(未拉起支付时为空) */
    trade?: PayTradeResult;
  }>();

  const emit = defineEmits<{
    /** 查看退款详情 */
    viewRefund: [refund: RefundOrderResult];
  }>();

  /** 流水行(收款 / 退款) */
  interface LedgerRow {
    /** 金额(分) */
    amount?: number | string;
    /** 行标识 */
    key: string;
    /** 单号(收款-资金交易号 / 退款-退款号) */
    no: string;
    /** 对应的退款单(退款行携带, 供「查看」跳退款详情) */
    refund?: RefundOrderResult;
    /** 状态文案 */
    status: string;
    /** 发生时间 */
    time?: string;
    /** 收款 / 退款 */
    type: 'pay' | 'refund';
  }

  /** 表格列 */
  interface LedgerColumn {
    align?: 'right';
    dataIndex?: string;
    key: string;
    title: string;
    width?: number;
  }

  /**
   * 时间正序比较(yyyy-MM-dd HH:mm:ss 字典序即时间序; 无时间的行排在最后)
   */
  function compareTime(a?: string, b?: string): number {
    if (!a || !b) {
      return a ? -1 : b ? 1 : 0;
    }
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /** 流水行(资金流水为准, 缺的收款用交易补、缺的退款单用退款记录补) */
  const rows = computed<LedgerRow[]>(() => {
    const trade = props.trade;
    const list: LedgerRow[] = [];
    for (const flow of props.fundFlows) {
      if (flow.flowType === 'refund') {
        const refund = props.refunds.find((item) => !!item.refundNo && item.refundNo === flow.refundNo);
        list.push({
          amount: flow.amount,
          key: `refund:${flow.refundNo ?? ''}`,
          no: flow.refundNo ?? '',
          refund,
          status: refundStatusText(refund?.status),
          time: flow.finishTime,
          type: 'refund',
        });
      } else {
        list.push({
          amount: flow.amount,
          key: `pay:${flow.tradeNo ?? ''}`,
          no: flow.tradeNo ?? '',
          status: fundStatusText(trade?.status),
          time: flow.finishTime,
          type: 'pay',
        });
      }
    }
    // 资金交易已生成但流水里没有收款行: 用交易合成一条, 保证收款可见
    if (trade && !list.some((row) => row.type === 'pay')) {
      list.push({
        amount: trade.amount,
        key: `pay:${trade.tradeNo ?? ''}`,
        no: trade.tradeNo ?? '',
        status: fundStatusText(trade.status),
        time: trade.payTime,
        type: 'pay',
      });
    }
    // 尚未产生流水的退款单(如退款中)补一条退款行, 保证进行中的退款也可见
    const flowedRefundNos = new Set(list.filter((row) => row.type === 'refund').map((row) => row.no));
    for (const refund of props.refunds) {
      if (!refund.refundNo || flowedRefundNos.has(refund.refundNo)) {
        continue;
      }
      list.push({
        amount: refund.amount,
        key: `refund:${refund.refundNo}`,
        no: refund.refundNo,
        refund,
        status: refundStatusText(refund.status),
        time: refund.createTime ?? undefined,
        type: 'refund',
      });
    }
    return list.toSorted((a, b) => compareTime(a.time, b.time));
  });

  /** 收款行数 */
  const payCount = computed(() => rows.value.filter((row) => row.type === 'pay').length);

  /** 退款行数 */
  const refundCount = computed(() => rows.value.filter((row) => row.type === 'refund').length);

  /** 标题右侧数量(存在退款行时追加退款笔数) */
  const hint = computed(() =>
    refundCount.value > 0
      ? $t('payment.order.detail.fund.hintWithRefund', { pay: payCount.value, refund: refundCount.value })
      : $t('payment.order.detail.fund.hint', { pay: payCount.value }),
  );

  /**
   * 表格列(仅当存在退款行时才有「操作」列; 单号列不设宽度, 吸收剩余宽度)
   *
   * 走默认渲染的列必须带 dataIndex: 未带时单元格默认值是整行记录对象, 插槽没接住会渲染出错。
   */
  const columns = computed<LedgerColumn[]>(() => {
    const list: LedgerColumn[] = [
      { dataIndex: 'time', key: 'time', title: $t('payment.order.detail.column.time'), width: 180 },
      { dataIndex: 'type', key: 'type', title: $t('payment.order.detail.column.type'), width: 80 },
      { dataIndex: 'no', key: 'no', title: $t('payment.order.detail.column.no') },
      {
        align: 'right',
        dataIndex: 'amount',
        key: 'amount',
        title: $t('payment.order.detail.column.amount'),
        width: 130,
      },
      { dataIndex: 'status', key: 'status', title: $t('payment.order.detail.column.status'), width: 100 },
    ];
    if (refundCount.value > 0) {
      list.push({ key: 'operation', title: $t('common.operation'), width: 70 });
    }
    return list;
  });

  /** 类型文字颜色(静态字面量, 保证 Tailwind 可扫描生成) */
  const typeClassMap: Record<LedgerRow['type'], string> = {
    pay: 'text-green-600 dark:text-green-400',
    refund: 'text-orange-600 dark:text-orange-400',
  };

  /**
   * 流水金额(收款为正 / 退款为负)
   */
  function amountText(row: LedgerRow): string {
    if (row.type === 'refund') {
      return formatNegativeMoney(row.amount);
    }
    const money = formatMoney(row.amount);
    return money === '-' ? money : `+${money}`;
  }

  /**
   * 流水金额颜色(退款为红色, 收款默认色)
   */
  function amountClass(row: LedgerRow): string {
    return row.type === 'refund' ? 'text-red-600 dark:text-red-400' : '';
  }

  /**
   * 查看退款详情(仅带退款单的退款行)
   */
  function handleViewRefund(row: LedgerRow) {
    if (row.refund) {
      emit('viewRefund', row.refund);
    }
  }
</script>

<template>
  <DetailEmpty v-if="!trade" :text="$t('payment.order.detail.empty.noFundTrade')" />
  <DetailSection v-else :title="$t('payment.order.detail.section.fundFlow')" :hint="hint">
    <a-table :columns="columns" :data-source="rows" :pagination="false" row-key="key" size="small" table-layout="fixed">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'time'">
          <span class="font-mono text-xs">{{ formatTime((record as LedgerRow).time) }}</span>
        </template>
        <template v-else-if="column.key === 'type'">
          <span :class="typeClassMap[(record as LedgerRow).type]">
            {{ flowTypeText((record as LedgerRow).type) }}
          </span>
        </template>
        <template v-else-if="column.key === 'no'">
          <span class="font-mono text-xs">{{ (record as LedgerRow).no }}</span>
        </template>
        <template v-else-if="column.key === 'amount'">
          <span class="font-mono" :class="amountClass(record as LedgerRow)">
            {{ amountText(record as LedgerRow) }}
          </span>
        </template>
        <template v-else-if="column.key === 'operation'">
          <!-- 收款行没有可查看的退款单: 显式渲染空节点, 插槽返回空时表格会回落渲染整行记录 -->
          <a-button
            v-if="(record as LedgerRow).refund"
            type="link"
            size="small"
            @click="handleViewRefund(record as LedgerRow)"
          >
            {{ $t('common.view') }}
          </a-button>
          <span v-else></span>
        </template>
      </template>
    </a-table>
    <DetailEmpty v-if="refundCount === 0" :text="$t('payment.order.detail.empty.noRefund')" />
  </DetailSection>
</template>
