<script lang="ts" setup>
  import type { AllocDetailResult, AllocOrderResult } from '#/api/payment/order/alloc-order.api';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { formatRatioPercent } from '@daxpay/ui-biz/utils/alloc-ratio';

  import DetailSection from '#/components/detail/DetailSection.vue';

  import { allocStatusColorMap, allocStatusText, formatMoney, formatTime, lookupLabel } from '../../constants';
  import DetailEmpty from '../DetailEmpty.vue';

  defineOptions({ name: 'PayAllocTab' });

  /**
   * 支付详情 · 分账 Tab
   *
   * 分账记录列表 + 分账明细(聚合结果内嵌 details); 没有记录时按当前分账状态给出一行说明。
   * 发起分账入口在头部(待分账且有权限时出现), 本 Tab 不再重复放置。
   */
  const props = defineProps<{
    /** 分账记录 */
    allocs: AllocOrderResult[];
    /** 资金交易分账状态(空态说明用) */
    allocStatus?: string;
  }>();

  /** 是否存在按组分账记录(有 groupId 才展示分账组列) */
  const hasAllocGroup = computed(() => props.allocs.some((alloc) => !!alloc.groupId));

  /** 分账记录表格列 */
  const allocColumns = computed(() => [
    { dataIndex: 'allocNo', key: 'allocNo', title: $t('payment.order.field.allocNo'), width: 210 },
    { dataIndex: 'title', key: 'title', title: $t('payment.order.detail.column.allocTitle'), ellipsis: true },
    {
      align: 'right' as const,
      dataIndex: 'amount',
      key: 'amount',
      title: $t('payment.order.detail.column.allocAmount'),
      width: 130,
    },
    { dataIndex: 'status', key: 'status', title: $t('payment.order.detail.column.status'), width: 130 },
    // 按组分账时后端记录分账组ID, 手填接收方的分账单无此值
    ...(hasAllocGroup.value
      ? [{ dataIndex: 'groupId', key: 'groupId', title: $t('payment.order.alloc.groupIdLabel'), width: 130 }]
      : []),
    { key: 'finishTime', title: $t('payment.order.detail.column.finishTime'), width: 170 },
  ]);

  /** 分账明细表格列 */
  const detailColumns = computed(() => [
    { dataIndex: 'receiverType', key: 'receiverType', title: $t('payment.order.field.receiverType'), width: 130 },
    {
      dataIndex: 'receiverAccount',
      key: 'receiverAccount',
      title: $t('payment.order.field.receiverAccount'),
      ellipsis: true,
    },
    {
      dataIndex: 'receiverName',
      key: 'receiverName',
      title: $t('payment.order.detail.column.receiverName'),
      width: 130,
    },
    {
      align: 'right' as const,
      dataIndex: 'amount',
      key: 'amount',
      title: $t('payment.order.detail.column.amount'),
      width: 120,
    },
    // 分账比例(万分比转百分比): 按组分账的明细记录成员比例快照, 手填金额的明细为空
    { dataIndex: 'ratio', key: 'ratio', title: $t('payment.order.alloc.ratioLabel'), width: 100 },
    { dataIndex: 'result', key: 'result', title: $t('payment.order.alloc.detailResultLabel'), width: 100 },
    { key: 'finishTime', title: $t('payment.order.detail.column.finishTime'), width: 170 },
  ]);

  /** 全部分账明细(多笔分账单的明细合并展示, 带分账单号) */
  const allocDetails = computed<Array<AllocDetailResult & { key: string }>>(() => {
    const list: Array<AllocDetailResult & { key: string }> = [];
    for (const alloc of props.allocs) {
      for (const [index, detail] of (alloc.details ?? []).entries()) {
        list.push({
          ...detail,
          key: `${alloc.allocNo ?? alloc.id ?? index}-${detail.outDetailId ?? index}`,
        });
      }
    }
    return list;
  });

  /** 空态文案(请求了分账但产品不支持已降级时如实说明, 其余按未发起展示) */
  const emptyText = computed(() =>
    props.allocStatus === 'unsupported'
      ? $t('payment.order.detail.empty.allocUnsupported')
      : $t('payment.order.detail.empty.noAlloc'),
  );

  /**
   * 分账状态标签颜色
   */
  function allocColor(status?: string): string {
    return status ? (allocStatusColorMap[status] ?? 'default') : 'default';
  }

  /**
   * 明细结果文案(复用分账订单列表的明细结果词条)
   */
  function detailResultText(result?: string): string {
    return lookupLabel(
      {
        fail: $t('payment.order.alloc.detailResult.fail'),
        pending: $t('payment.order.alloc.detailResult.pending'),
        success: $t('payment.order.alloc.detailResult.success'),
      },
      result,
    );
  }

  /**
   * 接收方类型文案(复用分账订单列表词条)
   */
  function receiverTypeText(type?: string): string {
    if (!type) {
      return '-';
    }
    const key = `payment.order.receiverType.${type}`;
    const text = $t(key);
    return text && text !== key ? text : type;
  }
</script>

<template>
  <div>
    <DetailSection
      :title="$t('payment.order.detail.section.allocRecords')"
      :hint="$t('payment.order.detail.count', { count: allocs.length })"
    >
      <a-table
        v-if="allocs.length > 0"
        :columns="allocColumns"
        :data-source="allocs"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'allocNo'">
            <span class="font-mono text-xs">{{ (record as AllocOrderResult).allocNo || '-' }}</span>
          </template>
          <template v-else-if="column.key === 'title'">
            {{ (record as AllocOrderResult).title || '-' }}
          </template>
          <template v-else-if="column.key === 'amount'">
            <span class="font-mono">{{ formatMoney((record as AllocOrderResult).amount) }}</span>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="allocColor((record as AllocOrderResult).status)">
              {{ allocStatusText((record as AllocOrderResult).status) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'groupId'">
            <span class="font-mono text-xs">{{ (record as AllocOrderResult).groupId || '-' }}</span>
          </template>
          <template v-else-if="column.key === 'finishTime'">
            <span class="font-mono text-xs">{{ formatTime((record as AllocOrderResult).finishTime) }}</span>
          </template>
        </template>
      </a-table>
      <DetailEmpty v-else :text="emptyText" />
    </DetailSection>

    <DetailSection
      v-if="allocDetails.length > 0"
      :title="$t('payment.order.detail.section.allocDetails')"
      :hint="$t('payment.order.detail.count', { count: allocDetails.length })"
    >
      <a-table :columns="detailColumns" :data-source="allocDetails" :pagination="false" row-key="key" size="small">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'receiverType'">
            {{ receiverTypeText((record as AllocDetailResult).receiverType) }}
          </template>
          <template v-else-if="column.key === 'receiverAccount'">
            <span class="font-mono text-xs">{{ (record as AllocDetailResult).receiverAccount || '-' }}</span>
          </template>
          <template v-else-if="column.key === 'receiverName'">
            {{ (record as AllocDetailResult).receiverName || '-' }}
          </template>
          <template v-else-if="column.key === 'amount'">
            <span class="font-mono">{{ formatMoney((record as AllocDetailResult).amount) }}</span>
          </template>
          <template v-else-if="column.key === 'ratio'">
            {{ formatRatioPercent((record as AllocDetailResult).ratio) }}
          </template>
          <template v-else-if="column.key === 'result'">
            {{ detailResultText((record as AllocDetailResult).result) }}
          </template>
          <template v-else-if="column.key === 'finishTime'">
            <span class="font-mono text-xs">{{ formatTime((record as AllocDetailResult).finishTime) }}</span>
          </template>
        </template>
      </a-table>
    </DetailSection>
  </div>
</template>
