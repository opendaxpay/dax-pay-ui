<script lang="ts" setup>
  import type { GatewayOrderResult } from '#/api/payment/order/gateway-order.api';
  import type { NormalOrderResult, OrderGoodsItem } from '#/api/payment/order/normal-order.api';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import DetailSection from '#/components/detail/DetailSection.vue';

  import { formatMoney, toAmount } from '../../constants';
  import DetailEmpty from '../DetailEmpty.vue';

  defineOptions({ name: 'PayGoodsTab' });

  /**
   * 支付详情 · 商品明细 Tab
   *
   * 展示下单时随请求提交的商品快照(goodsDetail), 即通道侧实际收到的商品信息:
   * 明细表(名称/编码/分类/单价/数量/小计/描述) + 件数与金额合计。
   * 普通订单与网关订单共用, 未提交商品明细时给显式空态。
   */
  const props = defineProps<{
    /** 网关订单(网关类型时下发) */
    gatewayOrder?: GatewayOrderResult;
    /** 普通订单(普通类型时下发) */
    normalOrder?: NormalOrderResult;
    /** 订单类型(normal/gateway) */
    orderType: string;
  }>();

  /** 当前订单(按类型取) */
  const order = computed(() => (props.orderType === 'gateway' ? props.gatewayOrder : props.normalOrder));

  /** 商品明细行(带表格 key 与小计; 商品编码允许重复, 不用编码作 key) */
  interface GoodsRow extends OrderGoodsItem {
    key: number;
    /** 小计(分) = 单价 × 数量 */
    subtotal: number;
  }

  /** 商品明细表格列 */
  interface GoodsColumn {
    align?: 'right';
    dataIndex?: string;
    ellipsis?: boolean;
    key: string;
    title: string;
    width?: number;
  }

  /** 商品明细行(后端 Long 可能序列化为字符串, 计算前统一归一到数字) */
  const goodsRows = computed<GoodsRow[]>(() =>
    (order.value?.goodsDetail ?? []).map((item, index) => ({
      ...item,
      key: index,
      subtotal: (toAmount(item.unitPrice) ?? 0) * (toAmount(item.quantity) ?? 0),
    })),
  );

  /** 商品明细列(描述列超长省略, 完整内容看悬浮提示) */
  const goodsColumns = computed<GoodsColumn[]>(() => [
    { dataIndex: 'goodsName', key: 'goodsName', title: $t('payment.order.detail.column.goodsName') },
    { dataIndex: 'goodsId', key: 'goodsId', title: $t('payment.order.detail.column.goodsId'), width: 180 },
    { dataIndex: 'category', key: 'category', title: $t('payment.order.detail.column.category'), width: 120 },
    {
      align: 'right',
      dataIndex: 'unitPrice',
      key: 'unitPrice',
      title: $t('payment.order.detail.column.unitPrice'),
      width: 120,
    },
    {
      align: 'right',
      dataIndex: 'quantity',
      key: 'quantity',
      title: $t('payment.order.detail.column.quantity'),
      width: 90,
    },
    {
      align: 'right',
      dataIndex: 'subtotal',
      key: 'subtotal',
      title: $t('payment.order.detail.column.subtotal'),
      width: 130,
    },
    {
      dataIndex: 'description',
      ellipsis: true,
      key: 'description',
      title: $t('payment.order.detail.column.description'),
    },
  ]);

  /** 商品件数合计 */
  const goodsCount = computed(() => goodsRows.value.reduce((sum, row) => sum + (toAmount(row.quantity) ?? 0), 0));

  /** 商品金额合计(分) */
  const goodsAmount = computed(() => goodsRows.value.reduce((sum, row) => sum + row.subtotal, 0));
</script>

<template>
  <div>
    <DetailSection
      v-if="goodsRows.length > 0"
      :hint="$t('payment.order.detail.goodsSummary', { amount: formatMoney(goodsAmount), count: goodsCount })"
      :title="$t('payment.order.detail.section.goodsDetail')"
    >
      <a-table
        :columns="goodsColumns"
        :data-source="goodsRows"
        :pagination="false"
        :scroll="{ x: 960 }"
        row-key="key"
        size="small"
        table-layout="fixed"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'goodsId'">
            <span class="font-mono text-xs">{{ (record as GoodsRow).goodsId || '-' }}</span>
          </template>
          <template v-else-if="column.key === 'category'">
            {{ (record as GoodsRow).category || '-' }}
          </template>
          <template v-else-if="column.key === 'unitPrice'">
            <span class="font-mono">{{ formatMoney((record as GoodsRow).unitPrice) }}</span>
          </template>
          <template v-else-if="column.key === 'quantity'">
            <span class="font-mono">{{ (record as GoodsRow).quantity ?? '-' }}</span>
          </template>
          <template v-else-if="column.key === 'subtotal'">
            <span class="font-mono font-medium">{{ formatMoney((record as GoodsRow).subtotal) }}</span>
          </template>
          <template v-else-if="column.key === 'description'">
            <span :title="(record as GoodsRow).description || ''">{{ (record as GoodsRow).description || '-' }}</span>
          </template>
        </template>
      </a-table>
    </DetailSection>
    <DetailSection v-else :title="$t('payment.order.detail.section.goodsDetail')">
      <DetailEmpty :text="$t('payment.order.detail.empty.noGoods')" />
    </DetailSection>
  </div>
</template>
