<script lang="ts" setup>
  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { moneyText, toAmount } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayGoodsTab' });

  /**
   * 支付详情 · 商品明细
   *
   * 展示下单时随请求提交的商品快照(goodsDetail), 即通道侧实际收到的商品信息:
   * 明细表(名称/编码/分类/单价/数量/小计/描述) + 件数与金额合计;
   * 商户未提交商品明细时给显式空态。
   */
  const props = defineProps<{ detail: PayOrderView }>();

  // 商品明细行(带表格 key 与小计; 商品编码允许重复, 不用编码作 key)
  interface GoodsRow {
    key: number;
    category?: string;
    description?: string;
    goodsId?: string;
    goodsName?: string;
    quantity?: number;
    /** 小计(分) = 单价 × 数量 */
    subtotal: number;
    unitPrice?: number;
  }

  // 商品明细表格列
  interface GoodsColumn {
    align?: 'right';
    dataIndex?: string;
    ellipsis?: boolean;
    key: string;
    title: string;
    width?: number;
  }

  // 商品明细行(后端 Long 可能序列化为字符串, 计算前统一归一到数字)
  const goodsRows = computed<GoodsRow[]>(() =>
    (props.detail.goodsDetail ?? []).map((item, index) => ({
      category: item.category,
      description: item.description,
      goodsId: item.goodsId,
      goodsName: item.goodsName,
      key: index,
      quantity: toAmount(item.quantity),
      subtotal: (toAmount(item.unitPrice) ?? 0) * (toAmount(item.quantity) ?? 0),
      unitPrice: toAmount(item.unitPrice),
    })),
  );

  // 商品明细列(描述列超长省略, 完整内容看悬浮提示)
  const goodsColumns = computed<GoodsColumn[]>(() => [
    { dataIndex: 'goodsName', key: 'goodsName', title: $t('payment.order.detail.goods.name') },
    {
      dataIndex: 'goodsId',
      key: 'goodsId',
      title: $t('payment.order.detail.goods.goodsId'),
      width: 180,
    },
    { dataIndex: 'category', key: 'category', title: $t('payment.order.detail.goods.category'), width: 120 },
    {
      align: 'right',
      dataIndex: 'unitPrice',
      key: 'unitPrice',
      title: $t('payment.order.detail.goods.unitPrice'),
      width: 120,
    },
    {
      align: 'right',
      dataIndex: 'quantity',
      key: 'quantity',
      title: $t('payment.order.detail.goods.quantity'),
      width: 90,
    },
    {
      align: 'right',
      dataIndex: 'subtotal',
      key: 'subtotal',
      title: $t('payment.order.detail.goods.subtotal'),
      width: 130,
    },
    {
      dataIndex: 'description',
      ellipsis: true,
      key: 'description',
      title: $t('payment.order.detail.goods.description'),
    },
  ]);

  // 商品件数合计
  const goodsCount = computed(() => goodsRows.value.reduce((sum, row) => sum + (row.quantity ?? 0), 0));

  // 商品金额合计(分)
  const goodsAmount = computed(() => goodsRows.value.reduce((sum, row) => sum + row.subtotal, 0));
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection
      v-if="goodsRows.length > 0"
      :hint="$t('payment.order.detail.goods.total', { amount: moneyText(goodsAmount) ?? '-', count: goodsCount })"
      :title="$t('payment.order.detail.goods.title')"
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
            <span class="font-mono">{{ moneyText((record as GoodsRow).unitPrice) ?? '-' }}</span>
          </template>
          <template v-else-if="column.key === 'quantity'">
            <span class="font-mono">{{ (record as GoodsRow).quantity ?? '-' }}</span>
          </template>
          <template v-else-if="column.key === 'subtotal'">
            <span class="font-mono font-medium">{{ moneyText((record as GoodsRow).subtotal) ?? '-' }}</span>
          </template>
          <template v-else-if="column.key === 'description'">
            <span :title="(record as GoodsRow).description || ''">{{ (record as GoodsRow).description || '-' }}</span>
          </template>
        </template>
      </a-table>
    </DetailSection>
    <DetailSection v-else :title="$t('payment.order.detail.goods.title')">
      <DetailEmpty :text="$t('payment.order.detail.goods.empty')" />
    </DetailSection>
  </div>
</template>
