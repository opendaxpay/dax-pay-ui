<script lang="ts" setup>
  import type { TableColumnsType } from 'antdv-next';

  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { amountText, statusLabel } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayFundTab' });

  /**
   * 支付详情 · 资金与退款(一张流水表)
   *
   * 资金流水 + 资金交易 + 退款记录合并为按时间正序的流水(收款在前):
   * 资金流水存在时以它为准逐条出行, 资金交易存在但无收款行时合成一条收款行,
   * 尚未产生流水的退款单(如退款中)补一条退款行; 退款行可跳退款详情。
   */
  const props = defineProps<{ detail: PayOrderView }>();

  const emit = defineEmits<{ viewRefund: [id?: string] }>();

  /** 流水行 */
  interface LedgerRow {
    /** 金额(分, 恒为正数, 收支方向由 type 决定) */
    amount: number;
    /** 行唯一键 */
    key: string;
    /** 单号: 收款取资金交易号, 退款取退款号 */
    no: string;
    /** 退款单主键(跳退款详情) */
    refundId?: string;
    /** 状态文案 */
    status: string;
    /** 时间 */
    time?: string;
    /** 收款 / 退款 */
    type: 'pay' | 'refund';
  }

  // 分节权限(后端 permittedSections 裁剪)
  function hasSection(key: string): boolean {
    return props.detail.permittedSections.includes(key);
  }

  // 资金交易未生成(未拉起支付不生成); 无资金交易查看权限时不据此下结论
  const tradeMissing = computed(() => hasSection('trade') && !props.detail.trade);

  const ledgerRows = computed<LedgerRow[]>(() => {
    const d = props.detail;
    const flows = hasSection('fundFlow') ? (d.fundFlows ?? []) : [];
    const refunds = hasSection('refund') ? (d.refunds ?? []) : [];
    const payStatus = hasSection('trade') ? statusLabel('payment.order.fundStatus.', d.fundStatus) : '';
    const rows: LedgerRow[] = [];
    // 1. 资金流水逐条出行; 退款行按退款号匹配退款单取状态与主键
    flows.forEach((flow, index) => {
      const isRefund = flow.flowType === 'refund';
      const refund = isRefund ? refunds.find((row) => row.refundNo === flow.refundNo) : undefined;
      rows.push({
        key: flow.id || `flow-${index}`,
        type: isRefund ? 'refund' : 'pay',
        no: (isRefund ? flow.refundNo : flow.tradeNo) || '',
        amount: flow.amount ?? 0,
        time: flow.finishTime ?? flow.createTime ?? undefined,
        status: isRefund ? (refund ? statusLabel('payment.order.refund.status.', refund.status) : '') : payStatus,
        refundId: refund?.id ?? undefined,
      });
    });
    // 2. 资金交易存在但没有收款行 → 合成一条收款行
    if (hasSection('trade') && d.trade && !rows.some((row) => row.type === 'pay')) {
      rows.push({
        key: 'trade',
        type: 'pay',
        no: d.tradeNo || '',
        amount: d.trade.amount ?? d.amount ?? 0,
        time: d.payTime ?? d.trade.createTime ?? undefined,
        status: payStatus,
      });
    }
    // 3. 尚未产生流水的退款单补一条退款行(时间取创建时间), 保证退款中也可见
    refunds.forEach((refund, index) => {
      const refundNo = refund.refundNo || '';
      if (!rows.some((row) => row.type === 'refund' && row.no === refundNo)) {
        rows.push({
          key: refund.id || `refund-${index}`,
          type: 'refund',
          no: refundNo,
          amount: refund.amount ?? 0,
          time: refund.createTime ?? undefined,
          status: statusLabel('payment.order.refund.status.', refund.status),
          refundId: refund.id ?? undefined,
        });
      }
    });
    // 按时间正序, 同一时间收款在前, 无时间的排最后
    return rows.toSorted(
      (a, b) => (a.time ?? '~').localeCompare(b.time ?? '~') || (a.type === b.type ? 0 : a.type === 'pay' ? -1 : 1),
    );
  });

  const refundRowCount = computed(() => ledgerRows.value.filter((row) => row.type === 'refund').length);
  const payRowCount = computed(() => ledgerRows.value.length - refundRowCount.value);

  // 数量提示: N 笔收款, 存在退款行时追加 M 笔退款
  const hint = computed(() =>
    refundRowCount.value > 0
      ? $t('payment.order.detail.fund.hintPayRefund', { pay: payRowCount.value, refund: refundRowCount.value })
      : $t('payment.order.detail.fund.hintPay', { count: payRowCount.value }),
  );

  // 列: 单号列不设宽度, 吸收剩余宽度; 仅存在退款行时才有「操作」列
  const columns = computed<TableColumnsType<LedgerRow>>(() => {
    const list: TableColumnsType<LedgerRow> = [
      { title: $t('payment.order.detail.fund.colTime'), dataIndex: 'time', width: 180 },
      { title: $t('payment.order.detail.fund.colType'), dataIndex: 'type', width: 80 },
      { title: $t('payment.order.detail.fund.colNo'), dataIndex: 'no' },
      { title: $t('payment.order.detail.fund.colAmount'), dataIndex: 'amount', width: 130, align: 'right' },
      { title: $t('payment.order.detail.fund.colStatus'), dataIndex: 'status', width: 100 },
    ];
    if (refundRowCount.value > 0) {
      list.push({ title: $t('common.operation'), key: 'action', width: 70 });
    }
    return list;
  });
</script>

<template>
  <DetailEmpty v-if="tradeMissing" :text="$t('payment.order.detail.fund.empty')" />
  <DetailSection v-else :title="$t('payment.order.detail.fund.title')" :hint="hint">
    <a-table :columns="columns" :data-source="ledgerRows" :pagination="false" size="small" table-layout="fixed">
      <template #emptyText>
        <DetailEmpty :text="$t('payment.order.detail.fund.emptyList')" />
      </template>
      <template #bodyCell="{ column, record }">
        <span v-if="column.dataIndex === 'time'" class="font-mono text-xs">{{ formatDateTime(record.time) }}</span>
        <span
          v-else-if="column.dataIndex === 'type'"
          :class="record.type === 'pay' ? 'text-green-600 dark:text-green-400' : 'text-orange-600 dark:text-orange-400'"
        >
          {{
            record.type === 'pay' ? $t('payment.order.detail.fund.typePay') : $t('payment.order.detail.fund.typeRefund')
          }}
        </span>
        <span v-else-if="column.dataIndex === 'no'" class="break-all font-mono text-xs">{{ record.no }}</span>
        <span
          v-else-if="column.dataIndex === 'amount'"
          class="font-mono"
          :class="record.type === 'refund' ? 'text-red-600 dark:text-red-400' : ''"
        >
          {{ record.type === 'pay' ? '+' : '-' }}¥{{ amountText(record.amount) }}
        </span>
        <a-button
          v-else-if="column.key === 'action' && record.refundId"
          type="link"
          size="small"
          @click="emit('viewRefund', record.refundId)"
        >
          {{ $t('common.view') }}
        </a-button>
      </template>
    </a-table>
    <DetailEmpty v-if="hasSection('refund') && refundRowCount === 0" :text="$t('payment.order.detail.fund.noRefund')" />
  </DetailSection>
</template>

<style scoped>
  /* 流水表: 行间不画分隔线, 仅末行保留底边 */
  :deep(.ant-table-tbody > tr > td) {
    border-bottom: none;
  }

  :deep(.ant-table-tbody > tr:last-child > td) {
    border-bottom: 1px solid #f0f0f0;
  }
</style>
